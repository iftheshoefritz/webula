// The game half of the facing of a dilemma (#3299, batch 6a of #3184; `aboutTo`, #3300, batch 6b): its readers of the
// log, the Resolve of a `dilemmaResolved` entry with its parts (`partEvents`) and the parts of a `dilemmaContinued`
// (`continuedEventsOf`), and the windows of 3.g, of a moment of the facing and of a dilemma's pending action
// (`aboutToEventOf`), which no entry gives. The data half, the shapes, the specs and the filter, is
// `src/lib/triggers/events/dilemmaFacing.ts`. A new fact on an event changes the shape there and the reader here. No
// effect record gives these kinds, so the module has no `fromRecord`; a trigger's cost on an `aboutTo` reads the
// attempting group (`costGroup`).
//
// The Resolve and its parts stay in one reader: the timing reads the step of an entry's last event (`stepOfEvents`), so
// the parts, of the `personnelRemoved` and card verbs' kinds, follow the Resolve in this module, as they did in
// `unmoved`. `underUnfacedOf` stays in the game half of the overcome (`dilemmaOvercome.ts`), and `aboutToFaceEventOf`
// imports it from there.

import { dilemmaRequiresSkill } from '../../../../../lib/dilemmaBot/pile/requiresSkill';
import { STEP_OF_EVENT, type GameEvent, type GameEventOf } from '../../../../../lib/triggers/model';
import type { RecordEntry } from '../record/entries';
import { pendingDilemmaActionOf, revealedPileAttemptOf } from '../../attempt';
import { attemptingCards, facedDilemmaOf, findInstanceAnywhere, type TableState } from '../../tableReducer';
import { dilemmaRemoved, insteadRemoved } from './cardVerbs';
import { underUnfacedOf } from './dilemmaOvercome';
import { costKills, insteadKilled, insteadStopped } from './personnelRemoved';
import { nameOf, namedCards, names, onTable, stoppedByPlayer, withAttemptInProgress, type GameEventModule } from './shared';

type DilemmaFacingEvent = GameEventOf<'aboutToFaceDilemma' | 'dilemmaResolved' | 'facingDilemma' | 'aboutTo'>;

/**
 * The moment of the dilemma the table faces (#2075), or null when it faces none (`facedDilemmaOf`): the dilemma, the
 * attempted mission's slot and the unstopped personnel of the attempting group, at step `'dilemma.action'`. The
 * "When … facing a dilemma" responses wait for it.
 */
export function facingDilemmaEventOf(table: TableState): GameEvent | null {
  const faced = facedDilemmaOf(table);
  const attempt = table.attempt;
  if (!faced || !attempt) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return {
    kind: 'facingDilemma',
    dilemma: { id: faced.id, name: nameOf(faced) },
    missionIndex: attempt.missionIndex,
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) })),
    step: STEP_OF_EVENT.facingDilemma,
  };
}

/**
 * Step 3.g of the revealed dilemma of a bot attempt (#2185), or null: "f. Check dilemma for duplication, type, and cost.
 * If it fails any of these, it is overcome. Otherwise, the dilemma's cost is deducted from the total allowed. g. "When .
 * . . about to face . . . dilemma" triggers process." (Rulebook v4, Glossary › attempting missions, p. 16). It holds
 * while the face-up top card of the stack has its reveal snapshot and no action of its Resolve has applied (no
 * `applied`, no recorded choice, not resolved), and some attempting personnel is unstopped. The table runs the cost
 * check only for the bot, so a game by hand has no 3.g. `aboutToFaceTriggersOf` also drops it for a dilemma the cost
 * check overcame, a 3.d prevent prevented or a card returned, which is never faced. `faced` counts the dilemmas faced
 * in this attempt, this one included, from `log`: a dilemma prevented, returned or overcome at its reveal was not
 * faced. Derived, never stored, so an undo and a reload restore the moment.
 */
export function aboutToFaceEventOf(table: TableState, log: RecordEntry[] = []): GameEventOf<'aboutToFaceDilemma'> | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'face' || !top || top.face !== 'up') return null;
  if (!snapshot || snapshot.dilemmaId !== top.id || snapshot.resolved || snapshot.overcome || snapshot.applied?.length || snapshot.chosen)
    return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) }));
  if (!personnel.length) return null;
  const revealed = attempt.botRevealed ?? [];
  const before = revealed.slice(0, Math.max(0, revealed.indexOf(top.id)));
  const unfaced = new Set(
    log.flatMap((e) =>
      e.kind === 'dilemmaResolved' && !e.progress && typeof e.dilemmaId === 'string' && (e.prevented || e.returned || e.overcome)
        ? [e.dilemmaId]
        : [],
    ),
  );
  return {
    kind: 'aboutToFaceDilemma',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel,
    faced: before.filter((id) => !unfaced.has(id)).length + 1,
    bot: true,
    dilemmaType: String(top.card?.dilemmatype ?? '').toLowerCase(),
    underUnfaced: underUnfacedOf(table, log),
    step: STEP_OF_EVENT.aboutToFaceDilemma,
  };
}

/**
 * The pending action of the revealed dilemma as an "about to" event (#2076), or null: the next action of its list after
 * the progress (`pendingDilemmaActionOf`), with its op, its personnel and its index, at step `'dilemma.action'`. It is
 * derived, never stored, and no log entry gives it, so no `stopped` or `killed` subscriber hears an action that has not
 * happened. Null once a prevent was used on that action: "If a card, action, or effect is prevented, no further
 * response actions to that card, action, or effect may be taken" (Rulebook v4, Glossary › actions › Response actions,
 * p. 15). `prevented`: the card that prevents the whole dilemma (`revealedPreventionOf`), which leaves it no pending action.
 */
export function aboutToEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || !top) return null;
  const pending = pendingDilemmaActionOf(table, prevented);
  // A captive freed into the attempt (#3189), or an exchange (#3310), is no action a personnel is about to suffer.
  if (
    !pending?.action.op ||
    pending.action.op === 'join' ||
    pending.action.op === 'aboard' ||
    pending.action.op === 'joinFromShip' ||
    attempt.revealSnapshot?.preventedActions?.some((p) => p.index === pending.index)
  )
    return null;
  let requires: boolean | undefined;
  return {
    kind: 'aboutTo',
    op: pending.action.op,
    cards: pending.action.ids.map((id) => {
      const instance = findInstanceAnywhere(table, id)?.instance;
      return { id, name: instance ? nameOf(instance) : '' };
    }),
    byDilemma: true,
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action: pending.index,
    dilemmaCost: Number(top.card?.cost) || 0,
    // Read once and only when a row asks (#2864), as `revealedDilemmasOf` reads it: a dilemma that cannot be read
    // against the attempt requires a skill.
    get dilemmaRequiresSkill() {
      if (requires === undefined) {
        const read = revealedPileAttemptOf(table);
        requires = !read || dilemmaRequiresSkill(top.card, read);
      }
      return requires;
    },
    step: STEP_OF_EVENT.aboutTo,
  };
}

// The events of a dilemma's Resolve: the Resolve, then each stop, kill, brig and take of command of its ops. An entry in progress
// (#2069), whose dilemma has actions left, gives only the stops, kills and brigs applied so far, so the step stays in
// the facing of the dilemma until its last action applies. Its first event is the moment it stopped at (#2075), while
// the table still faces its dilemma, so the "When … facing a dilemma" offers keep one address through its parts.
export function resolvedEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' }>): GameEvent[] {
  const facing = entry.progress ? facingDilemmaEventOf(table) : null;
  const events: GameEvent[] = entry.progress
    ? facing && facing.kind === 'facingDilemma' && facing.dilemma.id === entry.dilemmaId
      ? [facing]
      : []
    : [{ kind: 'dilemmaResolved', dilemma: { name: String(entry.dilemma ?? '') } }];
  return [...events, ...partEvents(table, entry)];
}

/**
 * The stop, kill and brig events of a `dilemmaContinued` entry (#2166): the parts of a dilemma recorded after another
 * entry came between them and its `dilemmaResolved` entry. The continuation follows that entry, whose offers stand
 * through it (`lastActionEntry`), so `pendingTriggersOf` adds these after the entry's own events. Shran In Archer's
 * Debt's stop by Command Decisions lands there once a Pass came between the choice and the stop.
 */
export function continuedEventsOf(table: TableState, entry: RecordEntry): GameEvent[] {
  return entry.kind === 'dilemmaContinued'
    ? withAttemptInProgress(table, partEvents(table, entry)).map((e) => ({ ...e, step: STEP_OF_EVENT[e.kind] }))
    : [];
}

// The stops, kills, brigs and takes of command of a dilemma's entry or its continuation, and the stops of the prevents nested in it.
// They build a cost's kill and a prevent's stop or kill instead with the builders of the `personnelRemoved` game half
// (#3297), and a removal with those of the card verbs (#3302).
function partEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' | 'dilemmaContinued' }>): GameEvent[] {
  const events: GameEvent[] = [];
  // The dilemma that did it (#2166), by the instance id the entry records; a save from before #2166 may name none.
  const dilemma = typeof entry.dilemmaId === 'string' ? { dilemma: { id: entry.dilemmaId, name: String(entry.dilemma ?? '') } } : {};
  for (const op of Array.isArray(entry.ops) ? entry.ops : []) {
    const cards = names(op?.cards);
    if (!cards.length) continue;
    if (op.op === 'stop') events.push({ kind: 'stopped', cards: namedCards(table, cards, onTable), byDilemma: true, ...dilemma });
    if (op.op === 'kill')
      events.push({
        kind: 'killed',
        cards: namedCards(table, cards, (f) => f.place === 'discard'),
        byDilemma: true,
        ...dilemma,
      });
    if (op.op === 'brig')
      events.push({
        kind: 'brigged',
        cards: namedCards(table, cards, (f) => f.place === 'brig'),
        byDilemma: true,
        ...dilemma,
      });
    // Only a take of command loses command (#2452): a stop does not (Glossary › stopped, p. 19). A Resolve plays the
    // bot's pile, so the cause is the bot's.
    if (op.op === 'takeCommand')
      events.push({
        kind: 'commandLost',
        cards: namedCards(table, cards, (f) => f.place === 'commanded'),
        byDilemma: true,
        ...dilemma,
        owner: 'bot',
      });
  }
  // A prevent used between the dilemma's actions nests here, with the stop (#2083) or the kill (#2617) it did instead.
  for (const use of Array.isArray(entry.uses) ? entry.uses : [])
    if ('prevented' in use)
      events.push(
        ...stoppedByPlayer(table, insteadStopped(use.prevented)),
        ...costKills(table, insteadKilled(use.prevented)),
        ...insteadRemoved(table, use.prevented),
      );
  // A dilemma's removal from the game (#2974, Karyn Archer Displaced Descendant), each card found in the discard pile,
  // flagged. After the others, so an older save's records keep their addresses.
  for (const op of Array.isArray(entry.ops) ? entry.ops : [])
    if (op?.op === 'remove') events.push(...dilemmaRemoved(table, names(op.cards)));
  return events;
}

export const dilemmaFacingModule: GameEventModule<DilemmaFacingEvent> = {
  // Its overcomes follow, in the module of the overcome (`dilemmaOvercome.ts`, #3301).
  fromEntry: (entry, table) => (entry.kind === 'dilemmaResolved' ? resolvedEvents(table, entry) : []),
  // A dilemma's pending action (#2617, Brutal Experiments' "an equipment present"): the away team or crew facing it.
  // None for the three other kinds.
  costGroup: (table, event) => {
    const attempt = table.attempt;
    return event.kind === 'aboutTo' && attempt ? (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? undefined) : undefined;
  },
};
