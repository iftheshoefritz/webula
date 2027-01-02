// The game half of the overcome of a dilemma (#3301, batch 7 of #3184): its readers of the log, the windows of a pending
// overcome and of a pending return, which no entry gives, and the group a trigger's cost on a pending return reads as
// present. The data half, the shapes and the specs, is `src/lib/triggers/events/dilemmaOvercome.ts`. A new fact on an
// event changes the shape there and the reader here. No effect record gives these kinds, so the module has no
// `fromRecord`: its `fromEntry` reads the steps of a `triggerUsed` itself.
//
// It holds `underUnfacedOf` too, the dilemmas beneath the attempted mission that no attempt faced this turn, until the
// facing family moves (#3299): `aboutToFaceEventOf` of `gameEvents.ts` and the exchange's instruction half
// (`game/instructions/exchange/run.ts`) import it from here.

import { dilemmaOvercomeSpecs } from '../../../../../lib/triggers/events/dilemmaOvercome';
import type { GameEvent, GameEventCard, GameEventOf } from '../../../../../lib/triggers/model';
import type { RecordEntry, RecordMove } from '../record/entries';
import { pendingOvercomeIndexOf, pendingReturnIndexOf } from '../../attempt';
import { attemptingCards, findInstanceAnywhere, type TableState } from '../../tableReducer';
import { missionName, nameOf, names, type GameEventModule } from './shared';

type DilemmaOvercomeEvent = GameEventOf<'dilemmaOvercome' | 'aboutToOvercome' | 'aboutToReturn'>;

/**
 * The dilemmas beneath the attempted mission that no attempt faced this turn (#2187), each with its `dilemmatype`
 * lowercased: a `dilemmaResolved` entry of this turn faced its instance unless it prevented, returned or overcame it at
 * the reveal. Telle Macet's Aide's "a dual dilemma beneath this mission that this personnel has not faced this turn"
 * reads it: the table does not record who faced a dilemma, so a dilemma any attempt faced this turn is left out.
 */
export function underUnfacedOf(table: TableState, log: RecordEntry[]): (GameEventCard & { dilemmaType: string })[] {
  const attempt = table.attempt;
  if (!attempt) return [];
  const faced = new Set(
    log.flatMap((e) =>
      e.kind === 'dilemmaResolved' && e.turn === table.turn && typeof e.dilemmaId === 'string' && !(e.prevented || e.returned || e.overcome)
        ? [e.dilemmaId]
        : [],
    ),
  );
  return (table.missions[attempt.missionIndex]?.underMission ?? [])
    .filter((c) => c.card?.type === 'dilemma' && !faced.has(c.id))
    .map((c) => ({ id: c.id, name: nameOf(c), dilemmaType: String(c.card?.dilemmatype ?? '').toLowerCase() }));
}

/**
 * The pending overcome of the faced dilemma as an "about to be overcome" event (#2170, part C of #2087), or null: "4.
 * Overcoming Dilemmas a. After all dilemma actions are processed, if the Active Player has not been instructed to place
 * it somewhere, it is overcome." (Rulebook v4, Glossary › attempting missions, p. 16). The "When … about to be
 * overcome" responses answer it first, at step `'dilemma.aboutToOvercome'`. In a bot game, while the next action of
 * the revealed dilemma's Resolve is its overcome (`pendingOvercomeIndexOf`), so the stepped Resolve stops before it; in
 * a solo game, where the player moves dilemmas by hand, while the attempt faces the face-up top card of the stack,
 * before the player moves it (the owner's answer 4 on #2087). Derived, never stored.
 */
export function aboutToOvercomeEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.phase !== 'face' || !top || top.face !== 'up') return null;
  const bot = attempt.botSpend !== undefined;
  const action = bot ? pendingOvercomeIndexOf(table, prevented) : 0;
  if (action === null) return null;
  return {
    kind: 'aboutToOvercome',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action,
    ...(bot ? { bot: true as const } : {}),
    step: dilemmaOvercomeSpecs.aboutToOvercome.step,
  };
}

/**
 * The pending return of the faced dilemma to the dilemma pile as an "about to be returned" event (#2491), or null:
 * Facing Dilemmas (p. 11), "Sometimes a dilemma will tell you to place it in a specific location, like back in your
 * opponent's dilemma pile (place such cards face up on the bottom of that pile)". The "When … about to be returned"
 * responses answer it first, at step `'dilemma.aboutToReturn'`, while the next action of the revealed dilemma's Resolve
 * is its own return (`pendingReturnIndexOf`), so the stepped Resolve stops before it. Only in a bot game: in a solo game
 * the player moves the dilemma by hand, and no return action is there to wait for. Derived, never stored.
 */
export function aboutToReturnEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.phase !== 'face' || attempt.botSpend === undefined || !top || top.face !== 'up') return null;
  const action = pendingReturnIndexOf(table, prevented);
  if (action === null) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return {
    kind: 'aboutToReturn',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action,
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) })),
    step: dilemmaOvercomeSpecs.aboutToReturn.step,
  };
}

/**
 * The overcome of the dilemma a "When … about to be overcome" response exchanged for the faced one (#2170), from the
 * `exchangeDilemma` record of its use: The Trial Never Ended's "(The new dilemma is overcome.)". The faced dilemma went
 * to the dilemma pile, not beneath the mission, so it gives none.
 */
export function exchangedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const steps = Array.isArray(entry.effect?.steps) ? entry.effect.steps : [];
  return steps.flatMap((s) => {
    if (s?.step !== 'exchangeDilemma' || 'skipped' in s || typeof s.took !== 'string' || typeof s.mission !== 'string') return [];
    const { took, mission } = s;
    const missionIndex = table.missions.findIndex((m) => m.mission && nameOf(m.mission) === mission);
    if (missionIndex < 0) return [];
    const [dilemma] = underMissionRun(table, missionIndex, [took]);
    return [overcomeEvent(dilemma, missionIndex, 'exchanged')];
  });
}

// The dilemma a 3.b prevent overcame before it was revealed (#2186, James T. Kirk Original Thinker), beneath the
// attempted mission, prevented by the trigger's card, as a 3.d prevent's Resolve gives it.
export function unrevealedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const steps = Array.isArray(entry.effect?.steps) ? entry.effect.steps : [];
  return steps.flatMap((s) => {
    if (
      s?.step !== 'unrevealedDilemma' ||
      'skipped' in s ||
      s.to !== 'overcome' ||
      typeof s.card !== 'string' ||
      typeof s.mission !== 'string'
    )
      return [];
    const { card, mission } = s;
    const missionIndex = table.missions.findIndex((m) => m.mission && nameOf(m.mission) === mission);
    if (missionIndex < 0) return [];
    const [dilemma] = underMissionRun(table, missionIndex, [card]);
    return [{ ...overcomeEvent(dilemma, missionIndex, 'faced'), prevented: String(entry.card ?? '') }];
  });
}

// The run of dilemmas `named` beneath the mission of slot `missionIndex`, the last such run, as a move appends them, each
// with its instance id; by name alone where the table no longer holds the run.
function underMissionRun(table: TableState, missionIndex: number, named: string[]): GameEventCard[] {
  const under = table.missions[missionIndex]?.underMission ?? [];
  for (let i = under.length - named.length; i >= 0; i--) {
    if (named.every((name, k) => nameOf(under[i + k]) === name)) return named.map((name, k) => ({ id: under[i + k].id, name }));
  }
  return named.map((name) => ({ name }));
}

const overcomeEvent = (
  dilemma: GameEventCard,
  missionIndex: number,
  how: GameEventOf<'dilemmaOvercome'>['how'],
): GameEventOf<'dilemmaOvercome'> => ({
  kind: 'dilemmaOvercome',
  dilemma,
  missionIndex,
  how,
});

/**
 * The overcomes of a bot's finished Resolve (#2168, part A of #2087): the dilemma, when it went beneath the attempted
 * mission, "if the Active Player has not been instructed to place it somewhere, it is overcome" (Rulebook v4, Glossary ›
 * attempting missions, 4.a, p. 16), with the personnel its ops killed and stopped and the card that prevented it; and,
 * for an overcome over the spend (#1760), each of the `restUnder` after it, "along with any remaining dilemmas" (2.
 * Execute Orders › Facing Dilemmas, p. 12). A dilemma in progress, placed on the mission, in the core or returned to the
 * pile gives none.
 */
export function resolvedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' }>): GameEvent[] {
  if (entry.progress || typeof entry.went !== 'string' || !entry.went.startsWith('goes under ')) return [];
  const name = String(entry.dilemma ?? '');
  const snapshotId = table.attempt?.revealSnapshot?.dilemmaId;
  const slots = table.attempt ? [table.attempt.missionIndex] : table.missions.map((_, i) => i);
  // The slot and place of the dilemma beneath it: the snapshot's instance, else the last of its name.
  const found = slots
    .map((missionIndex) => {
      const under = table.missions[missionIndex]?.underMission ?? [];
      const byId = under.findIndex((c) => c.id === snapshotId);
      const at = byId >= 0 ? byId : under.findLastIndex((c) => nameOf(c) === name);
      return { missionIndex, under, at };
    })
    .find((f) => f.at >= 0);
  if (!found) return [];
  const { missionIndex, under, at } = found;
  const ops = Array.isArray(entry.ops) ? entry.ops : [];
  const by = (op: string) => ops.filter((o) => o?.op === op).flatMap((o) => names(o.cards));
  const killed = by('kill');
  const stopped = by('stop');
  const overCost = typeof entry.overcome === 'string';
  const rest = overCost && typeof entry.restUnder === 'number' ? under.slice(at + 1, at + 1 + entry.restUnder) : [];
  return [
    {
      ...overcomeEvent({ id: under[at].id, name }, missionIndex, overCost ? 'overCost' : 'faced'),
      ...(typeof entry.prevented === 'string' ? { prevented: entry.prevented } : {}),
      ...(killed.length ? { killed } : {}),
      ...(stopped.length ? { stopped } : {}),
    },
    ...rest.map((c) => overcomeEvent({ id: c.id, name: nameOf(c) }, missionIndex, 'overCost')),
  ];
}

/**
 * A solo game's overcome by hand (#2168): a move of a seen dilemma from the stack beneath the attempted mission while the
 * attempt faces dilemmas, the player's 4.a. A bot game overcomes by its Resolve, and the same move outside the facing is
 * a fix of the table.
 */
export function movedOvercomeEvents(table: TableState, move: RecordMove): GameEvent[] {
  const attempt = table.attempt;
  if (!attempt || attempt.phase !== 'face' || attempt.botSpend !== undefined) return [];
  if (move.from.kind !== 'dilemmaStack' || move.to.kind !== 'underMission' || move.to.mission !== missionName(table, attempt.missionIndex))
    return [];
  const seen = move.cards.filter((c): c is string => typeof c === 'string' && c !== '');
  return underMissionRun(table, attempt.missionIndex, seen).map((dilemma) => overcomeEvent(dilemma, attempt.missionIndex, 'faced'));
}

/**
 * Attempt done (#2168): the rest of the stack goes beneath the mission, each one overcome, not faced. "If all the
 * personnel you have attempting a mission are killed, stopped, or otherwise removed … the remaining dilemmas in your
 * opponent's dilemma stack are overcome" (Rulebook v4, 2. Execute Orders › Facing Dilemmas, p. 12). One action, with
 * one event per dilemma.
 */
export function endedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'attemptEnded' }>): GameEvent[] {
  const moved = names(entry.moved);
  const missionIndex = table.missions.findIndex((s) => s.mission && nameOf(s.mission) === entry.mission);
  if (!moved.length || missionIndex < 0) return [];
  return underMissionRun(table, missionIndex, moved).map((dilemma) => overcomeEvent(dilemma, missionIndex, 'noOneLeft'));
}

// The overcomes of an entry, in the order `unmoved` gave them before their move.
function entryEvents(entry: RecordEntry, table: TableState): GameEvent[] {
  switch (entry.kind) {
    case 'move':
      // A held play (#2057) has not landed yet, so it overcame nothing. A `move` entry is one drag of one zone's
      // selection, or a play with its "when you play" effect (`effects`, `effectOf`), so no entry holds both an
      // overcome and an effect's records: their order across kinds moves no step (`stepOfEvents`).
      if (entry.held === true || !Array.isArray(entry.moves)) return [];
      return entry.moves.flatMap((m) => movedOvercomeEvents(table, m));
    case 'dilemmaResolved':
      return resolvedOvercomeEvents(table, entry);
    case 'attemptEnded':
      // Before the fail of the module of the attempt's end (`attemptEnd.ts`, #3298).
      return endedOvercomeEvents(table, entry);
    case 'triggerUsed':
      // The overcome an exchange transferred (#2303), after the exchange's records; a 3.b prevent's overcome.
      return [...exchangedOvercomeEvents(table, entry), ...unrevealedOvercomeEvents(table, entry)];
    default:
      return [];
  }
}

export const dilemmaOvercomeModule: GameEventModule<DilemmaOvercomeEvent> = {
  fromEntry: (entry, table) => entryEvents(entry, table),
  // The personnel facing the dilemma of a pending return (#2621), Essential Regrets' "your personnel … is facing a
  // dilemma …, stop that personnel", found on the table. None for the two other kinds.
  costGroup: (table, event) =>
    event.kind === 'aboutToReturn'
      ? event.personnel.flatMap((c) => {
          const found = c.id ? findInstanceAnywhere(table, c.id)?.instance : undefined;
          return found ? [found] : [];
        })
      : undefined,
};
