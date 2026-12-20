// The resolve of a dilemma in parts (#2219): the later parts of a resolve, the prevents and attempt abilities
// used while facing it, and the Cancel of the resolving event.

import { TableAction, TableState, tableReducer } from '../tableReducer';
import { revealedPreventionOf } from '../triggers';
import { type ChargeTarget, type DilemmaResolvedFields, type RecordEntry, type NestedTriggerUse, moveCosts } from './record/entries';
import { cardName, recordEntryFor } from './record/entryFor';
import { effectiveRecord } from './record/facts';
import type { GameAction, GameState } from './state';

// The charge of the play that moved the resolving event in (#1728): the last move into the resolving zone
// in the effective log. The zone holds one card and a move is the one way in, and undo drops the later
// entries, so that move is this card's. Null when that move charged nothing, outside play and draw.
function resolvingPlayOf(log: RecordEntry[], name: string): ChargeTarget | null {
  return resolvingMoveOf(log, name)?.target ?? null;
}

// The last move into the resolving zone in the effective log (#1764), with its charge, or null with none.
function resolvingMoveOf(log: RecordEntry[], name: string): { target: ChargeTarget | null; fromDiscard: boolean } | null {
  const effective = effectiveRecord(log);
  for (let i = effective.length - 1; i >= 0; i--) {
    const entry = effective[i];
    if (entry.kind !== 'move') continue;
    for (let m = entry.moves.length - 1; m >= 0; m--) {
      const move = entry.moves[m];
      if (move.to.kind !== 'resolving') continue;
      const c = move.cards.lastIndexOf(name);
      const cost = c >= 0 ? moveCosts(move)?.[c] : null;
      return { target: typeof cost === 'number' ? { entry: i, move: m, card: c } : null, fromDiscard: move.from.kind === 'discard' };
    }
  }
  return null;
}

// Whether the resolving event was recalled (#1764): the play that moved it in, the last move into the
// resolving zone in the effective log, came from the discard pile and was charged. A Recall play is the one
// charged move from the discard pile into the zone, so an undo, a redo and a reload agree.
export function resolvingRecalled(state: { table: TableState; log: RecordEntry[] }): boolean {
  const event = state.table.resolving;
  if (!event) return false;
  const move = resolvingMoveOf(state.log, cardName(state.table, event.id));
  return !!move?.fromDiscard && move.target !== null;
}

// The end of a resolve model's last step: the event goes to the discard pile, and a `removed` one (a recalled one,
// #1764, or one whose text removes it, #2530) is then removed from the game there, as Resolved → Remove from game
// leaves it.
export function finishResolving(table: TableState, id: string, removed: boolean): TableState {
  const discarded = tableReducer(table, { type: 'move', id, to: 'discard' });
  return removed && discarded !== table
    ? tableReducer(discarded, { type: 'setRemovedFromGame', ids: [id], removedFromGame: true })
    : discarded;
}

// A Cancel of the resolving event (#1728): it goes to the end of the hand, uncharged, and the entry names
// its play's charge, which the effective log then reads as no play. Nothing resolving changes nothing.
export function cancelResolvingState(state: GameState): GameState {
  const event = state.table.resolving;
  if (!event) return state;
  // A recalled event (#1764) goes back to the end of the discard pile, not marked removed.
  const recalled = resolvingRecalled(state);
  const table = tableReducer(state.table, { type: 'move', id: event.id, to: recalled ? 'discard' : 'hand' });
  if (table === state.table) return state;
  const card = cardName(state.table, event.id);
  const target = resolvingPlayOf(state.log, card);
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
