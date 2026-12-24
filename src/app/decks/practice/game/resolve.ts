// The resolve of a dilemma in parts (#2219): the later parts of a resolve, the prevents and attempt abilities
// used while facing it, and the Cancel of the resolving event.

import { ResolvingDriver, ResolvingUse, TableAction, TableState, findInstanceAnywhere, resolvingTop, tableReducer } from '../tableReducer';
import { moveCharge } from '../../../../lib/playCost';
import {
  resolvingTopRecord,
  withEffectHeld,
  withEffectRestored,
  withOrderInProgress,
  withResolvingInProgress,
  withResolvingUse,
  withTriggerInProgress,
} from './effectInProgress';
import { playAnswered, revealedPreventionOf, sameTriggerTarget } from '../triggers';
import { playWindowOpen } from './pending';
import { withAttemptAbilityResolved, withNoInputStages } from './uses';
import { type ChargeTarget, type DilemmaResolvedFields, type RecordEntry, type NestedTriggerUse, moveCosts } from './record/entries';
import { cardName, recordEntryFor } from './record/entryFor';
import { effectiveRecord } from './record/facts';
import type { GameAction, GameState } from './state';

// Whether the top resolving card was recalled (#1764): the play that moved it in, kept in its own record (#2594), came
// from the discard pile and was charged. A Recall play is the one charged move from the discard pile into the zone.
export function resolvingRecalled(state: { table: TableState }): boolean {
  const own = resolvingTopRecord(state.table);
  return !!own?.fromDiscard && !!own.play;
}

// The pass of a card through the resolving zone (#2595): `playIntoResolving` puts it in, `finishResolving` takes it out.
// An event's drag and Recall put it in by a plain `move`; an interrupt's use (an order, a response, an attempt ability)
// by `playIntoResolving`. Both leave by `finishResolving`, at the end of the resolve model or of the use's order or
// trigger (`finishDriven`).

// An interrupt played by its use goes on top of the resolving zone, with the charge of a play from the hand, even when
// the zone holds a card: "An interrupt is a card representing an important occurrence, which you destroy (place in
// your discard pile) after you play it." (Types of Cards › Interrupt, p. 5) The plain `move` into a zone that holds a
// card stays refused (only a response puts a card on top), so the cards beneath step aside for the move and come back
// under it. Its record names its `use` (#2596), whose entry opens its response window, and `driver`, the order, trigger
// or attempt ability (#2675) that resolves it once that window closes. One with no driver leaves when the window closes
// (`withResolvingSettled`), in the same action when nothing answers its play. With no use, the caller takes it out
// again. The same table when the card cannot move.
export function playIntoResolving(table: TableState, id: string, use?: ResolvingUse, driver?: ResolvingDriver): TableState {
  const instance = findInstanceAnywhere(table, id)?.instance;
  if (!instance) return table;
  const charge = moveCharge(table.segment, 'hand', 'resolving', instance.card);
  const cleared: TableState = { ...table, resolving: [] };
  const moved = tableReducer(cleared, { type: 'move', id, to: 'resolving', ...(charge?.kind === 'play' ? { cost: charge.cost } : {}) });
  if (moved === cleared) return table;
  const entered = { ...moved, resolving: [...table.resolving, ...moved.resolving] };
  // The order or trigger in progress of the card it goes on top of waits on that card's record (#2675).
  const beneath = resolvingTop(table);
  const held = beneath ? withEffectHeld(entered, beneath.id) : entered;
  return use ? withResolvingUse(held, id, use, driver) : held;
}

// A prevent of the play of the resolving card `id` (#2596): "'Prevent' response actions are taken after costs are paid,
// but before any other response action can be taken. … any costs of the prevented action remain paid" (Glossary ›
// actions › Response actions, p. 15). Its text never resolves: the order or trigger that played it ends with no stage,
// an attempt ability's change is dropped with its record (#2675), and the card goes to its owner's discard pile. No
// charge changes. No prevent names another place yet; one that does passes it here. The same table when the card is
// not in the zone.
export function withPlayPrevented(table: TableState, id: string): TableState {
  const own = table.effect?.resolving?.find((r) => r.id === id);
  if (!own) return table;
  const driver = own.driver;
  let ended = table;
  if (driver?.kind === 'order' && table.effect?.order?.entry === driver.entry) ended = withOrderInProgress(ended, undefined);
  if (driver?.kind === 'trigger' && table.effect?.trigger && sameTriggerTarget(table.effect.trigger.target, driver.target))
    ended = withTriggerInProgress(ended, undefined);
  return finishResolving(ended, id, false);
}

// A prevent of the pending play of the card `id` (#2057, `TableState.heldPlay`): "Sometimes a response action prevents
// another action before its effect takes place. When this happens, any costs of the prevented action remain paid."
// (Glossary › actions › Response actions, p. 15) The card leaves the play, which lands its other cards on Skip or Pass,
// and goes to its owner's discard pile, Cascade Virus's "prevent that and place the personnel in its owner's discard
// pile". No charge changes. No prevent names another place yet (Alarming Rumors's "on top of its owner's deck"); the
// first card that does passes it here. The same table when the card is not pending.
export function withHeldPlayPrevented(table: TableState, id: string): TableState {
  const held = table.heldPlay;
  if (!held?.moves.some((m) => m.id === id)) return table;
  const moves = held.moves.filter((m) => m.id !== id);
  const { heldPlay: _prevented, ...unheld } = table;
  const left: TableState = moves.length ? { ...unheld, heldPlay: { moves } } : unheld;
  return tableReducer(left, { type: 'move', id, to: 'discard' });
}

// The actions that put back a table as it was: no card leaves the zone on them.
const RESTORES: GameAction['type'][] = ['undo', 'redo', 'restore', 'reset', 'resetWithPiles'];

/**
 * The resolving cards after an action (#2596): while the top card was played by a use, its window of responses is
 * closed (`playWindowOpen`) and nothing drives it, it has nothing left to run, so it leaves, to the discard pile or out
 * of the game; the card beneath may then be in the same state, so it repeats. An attempt ability's interrupt (#2675)
 * leaves with its change (`withAttemptAbilityResolved`). A trigger that drives the top card runs
 * its stages that need no input once its window has closed (`withNoInputStages`), as its use does when nothing answers
 * its play. With no response, this happens in the action of the use, so the play goes through at once, as before.
 */
export function withResolvingSettled(before: GameState, action: GameAction, after: GameState): GameState {
  if (after === before || RESTORES.includes(action.type) || !after.table.resolving.length) return after;
  let state = after;
  for (;;) {
    const own = resolvingTopRecord(state.table);
    if (!own?.use || playWindowOpen(state)) return state;
    // An attempt ability's interrupt (#2675): its change applies, and it leaves, in an entry of its own.
    if (own.driver?.kind === 'attemptAbility') {
      const resolved = withAttemptAbilityResolved(state, own);
      if (resolved === state) return state;
      state = resolved;
      continue;
    }
    if (own.driver) return own.driver.kind === 'trigger' ? withNoInputStages(state) : state;
    const table = finishResolving(state.table, own.id, resolvingExitOf(own.use));
    if (table === state.table) return state;
    state = { ...state, table };
  }
}

// Where a card goes when its resolve ends (#2689): `false` the discard pile, `true` out of the game, `'deckBottom'` the
// bottom of the draw deck, `'hand'` the hand (#2960).
export type ResolvingExit = boolean | 'deckBottom' | 'hand';

// The exit a response gave the resolving card `id` (#2950, #2960): the bottom of the draw deck, or the hand. Undefined
// with none, so the card leaves as its own text says.
export const resolvingRespondedExitOf = (table: TableState, id: string): 'deckBottom' | 'hand' | undefined => {
  const own = table.effect?.resolving?.find((r) => r.id === id);
  return own?.toDeckBottom ? 'deckBottom' : own?.toHand ? 'hand' : undefined;
};

// The exit of a use's interrupt, or of an order's or a trigger's (#2689): "Place this interrupt on the bottom of your
// deck." (Warrior's Resolve), or "Remove this interrupt from the game.".
export const resolvingExitOf = (of: { removed?: true; removeFromGame?: true; toDeckBottom?: true }): ResolvingExit =>
  of.toDeckBottom ? 'deckBottom' : !!(of.removed || of.removeFromGame);

// The end of a card's resolve: it goes to the discard pile, and a `removed` one (a recalled event, #1764, one whose text
// removes it, #2530, or an interrupt's "Remove this interrupt from the game", #2595) is then removed from the game
// there, as Resolved → Remove from game leaves it. One whose exit is `'deckBottom'` (#2689, Warrior's Resolve) goes to
// the bottom of the draw deck instead. Its record goes with it; the cards beneath keep theirs. Nothing changes when the
// card is no longer in the zone: a save from before #2595 holds the interrupt in the discard pile.
export function finishResolving(table: TableState, id: string, exit: ResolvingExit): TableState {
  if (!table.resolving.some((c) => c.id === id)) return table;
  // A response placed it on the bottom of the draw deck (#2950), or put it in the hand (#2960), unless its own text
  // removes it from the game.
  const removed = exit !== true ? (resolvingRespondedExitOf(table, id) ?? exit) : exit;
  const discarded =
    removed === 'deckBottom'
      ? tableReducer(table, { type: 'move', id, to: 'drawDeck', position: 'bottom' })
      : removed === 'hand'
        ? tableReducer(table, { type: 'move', id, to: 'hand' })
        : tableReducer(table, { type: 'move', id, to: 'discard' });
  if (discarded === table) return table;
  const left = removed === true ? tableReducer(discarded, { type: 'setRemovedFromGame', ids: [id], removedFromGame: true }) : discarded;
  // The card beneath, the top again, takes back the effect in progress it held (#2675).
  return withEffectRestored(
    withResolvingInProgress(
      left,
      (left.effect?.resolving ?? []).filter((r) => r.id !== id),
    ),
  );
}

// The end of an order or trigger in progress (#2595): the resolving card it drives, when one is in the zone, leaves by
// `finishResolving`. The same table when it drives none.
export function finishDriven(table: TableState, drives: (driver: ResolvingDriver) => boolean, removed: ResolvingExit): TableState {
  const own = table.effect?.resolving?.find((r) => r.driver && drives(r.driver));
  return own ? finishResolving(table, own.id, removed) : table;
}

// A Cancel of the top resolving card (#1728): it goes to the end of the hand, uncharged, and the entry names
// its play's charge (its own record, #2594), which the effective log then reads as no play. Nothing resolving changes
// nothing.
export function cancelResolvingState(state: GameState): GameState {
  const event = resolvingTop(state.table);
  const own = resolvingTopRecord(state.table);
  // An interrupt its order or trigger drives (#2595), or that a use played (#2596), has no Cancel: Undo takes back its
  // use. Nor has a card whose play a response answered (#2596): Undo takes back that response.
  if (!event || !own || own.driver || own.use) return state;
  if (playAnswered(state)) return state;
  // A recalled event (#1764) goes back to the end of the discard pile, not marked removed.
  const recalled = resolvingRecalled(state);
  const table = tableReducer(state.table, { type: 'move', id: event.id, to: recalled ? 'discard' : 'hand' });
  if (table === state.table) return state;
  const card = cardName(state.table, event.id);
  const target = own.play ?? null;
  const entry: RecordEntry = {
    kind: 'playCancelled',
    card,
    ...(target ? { target } : {}),
    ...(recalled ? { returnedTo: 'discard' as const } : {}),
    turn: table.turn,
    segment: table.segment,
  };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// The `dilemmaResolved` entry of the dilemma `dilemmaId` while it is in progress (#2069): the index of the latest one
// with a `progress`, or -1.
function resolvingEntryOf(log: RecordEntry[], dilemmaId: string): number {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.kind === 'dilemmaResolved' && e.dilemmaId === dilemmaId && e.progress) return i;
  }
  return -1;
}

// Adds a part to the record of the dilemma in progress (#2069), with the table it left. While its `dilemmaResolved`
// entry, or that entry's continuation, is the last of the log, `amend` changes it and the undo snapshot stays, so one
// undo takes back every part since the entry began. Otherwise the part goes into a new `dilemmaContinued` entry, with
// its own undo snapshot, which later parts amend. Null when the log holds no entry of the dilemma in progress.
export function withDilemmaPart(
  state: GameState,
  dilemmaId: string,
  table: TableState,
  amend: <T extends DilemmaResolvedFields>(entry: T) => T,
): GameState | null {
  const target = resolvingEntryOf(state.log, dilemmaId);
  const resolved = state.log[target];
  if (!resolved || resolved.kind !== 'dilemmaResolved') return null;
  const last = state.log.length - 1;
  const entry = state.log[last];
  if (last === target) return { table, log: [...state.log.slice(0, -1), amend(resolved)], undo: state.undo, redo: [] };
  if (entry.kind === 'dilemmaContinued' && entry.target === target) {
    return { table, log: [...state.log.slice(0, -1), amend(entry)], undo: state.undo, redo: [] };
  }
  const added: RecordEntry = amend({
    kind: 'dilemmaContinued' as const,
    target,
    dilemma: resolved.dilemma,
    dilemmaId,
    ...(resolved.progress ? { progress: resolved.progress } : {}),
    ops: [],
    turn: state.table.turn,
    segment: state.table.segment,
  });
  return { table, log: [...state.log, added], undo: [...state.undo, state.table], redo: [] };
}

// The Resolve of a dilemma that a mandatory whole-dilemma prevent offer prevents (#2140, `revealedPreventionOf`) takes
// the offer: its use nests in the dilemma's entry, so the row's limit counts it and one undo takes back both.
export function withPreventUse(state: GameState, action: GameAction, entry: RecordEntry | null): RecordEntry | null {
  if (action.type !== 'resolveDilemma' || !action.prevented || entry?.kind !== 'dilemmaResolved') return entry;
  const offer = revealedPreventionOf(state)?.offer;
  if (!offer) return entry;
  const use: NestedTriggerUse = {
    target: { ...offer.target },
    card: offer.name,
    dilemmaId: action.dilemmaId,
    effect: { steps: [] },
    at: { ops: [], selected: 0, checks: 0 },
  };
  return { ...entry, uses: [...(entry.uses ?? []), use] };
}

// The fields a dispatch sets only once the dilemma is resolved, with its last action (#2069).
const RESOLVE_END_FIELDS = [
  'modifiers',
  'went',
  'added',
  'restReturned',
  'overcome',
  'restUnder',
  'prevented',
  'returned',
  'warnings',
] as const;

// `entry` with the record of a later dispatch (#2069): its ops merged by op, in order, its selections, checks and
// notes after the entry's, its progress, or none once it completes the dilemma, and its end fields.
function withResolvePart<T extends DilemmaResolvedFields>(entry: T, part: DilemmaResolvedFields): T {
  const ops = (Array.isArray(entry.ops) ? entry.ops : []).map((o) => ({ op: o.op, cards: [...o.cards] }));
  for (const { op, cards } of part.ops) {
    const same = ops.find((o) => o.op === op);
    if (same) same.cards.push(...cards);
    else ops.push({ op, cards: [...cards] });
  }
  const selected = [...(entry.selected ?? []), ...(part.selected ?? [])];
  const checks = [...(entry.checks ?? []), ...(part.checks ?? [])];
  const notes = [...(entry.notes ?? []), ...(part.notes ?? [])];
  const { progress: _progress, ...rest } = entry;
  const end = Object.fromEntries(RESOLVE_END_FIELDS.filter((k) => part[k] !== undefined).map((k) => [k, part[k]]));
  return {
    ...rest,
    ...(part.progress ? { progress: part.progress } : {}),
    ...(selected.length ? { selected } : {}),
    ...(checks.length ? { checks } : {}),
    ops,
    ...(notes.length ? { notes } : {}),
    ...end,
  } as T;
}

// A later dispatch of a dilemma resolved in several (#2069): one whose snapshot already applied actions. Its record
// goes into the dilemma's entry (`withDilemmaPart`), so the dilemma keeps one `dilemmaResolved` entry and one undo.
// Null for a first dispatch, which `recordEntryFor` logs as a new entry, and when the log holds no entry in progress.
export function laterResolveState(state: GameState, action: Extract<TableAction, { type: 'resolveDilemma' }>): GameState | null {
  const snapshot = state.table.attempt?.revealSnapshot;
  // A press after a recorded choice (#2077) is a later one too: the choice opened the dilemma's entry.
  if (!action.actions || !(snapshot?.applied?.length || snapshot?.chosen)) return null;
  const table = tableReducer(state.table, action);
  const part = recordEntryFor(state.table, action, table);
  if (!part || part.kind !== 'dilemmaResolved') return null;
  return withDilemmaPart(state, action.dilemmaId, table, (entry) => withResolvePart(entry, part));
}
