// Where the game is in the rulebook's timing sequences (#2005, part 1 of #2004), derived from the effective log and the
// table, never stored, as the trigger offers are (`triggers.ts`): the step the game last reached, and the spans that
// hold now, each with its subjects.
//
// The steps are the `TimingEvent`s of `src/lib/cards/model.ts`, one per kind of game event (`STEP_OF_EVENT`):
// - the turn (Turn Sequence, p. 8): `turn.start`, `segment.started` for each of play and draw cards, execute orders and
//   discard excess cards, and `turn.end`, the discard segment, where "At the end of each of your turns" actions are
//   performed after discarding (Discard Excess Cards, p. 13);
// - Glossary › playing a card (steps 1–10, p. 18): `play.played`, steps 8–9, "When … played" responses; the table
//   logs no earlier step of a play;
// - Glossary › attempting missions (steps 1–5, pp. 15–16): `attempt.begins` (1.b), `attempt.aboutToDrawDilemmas` (2.a,
//   derived from the table while the attempt waits for its first draw, #2151), `attempt.drawnDilemmas` (2.c, a bot's
//   draw, or derived from the table once a solo draw is done, #2657),
//   `attempt.chosenDilemmas` (2.e, a solo move to facing or a bot's Start, #2176), `dilemma.revealed` (3.d), `dilemma.resolved` (3.i done, the bot's Resolve), `mission.completed` (5.d); and the
//   `stopped`, `killed` and `brigged` of a dilemma's actions or the player's, and the `command.lost` of a take of
//   command (#2452);
// - `cards.drawn`, a card drawn in play and draw cards.
//
// The spans (`Span`), each the stretch of a "While":
// - `attemptingMission`: an attempt is in progress. "(When/While) … is attempting a mission" text "may be used at any
//   time until the end of step 4.a" (3.h) and again "until the end of the mission attempt" (5.a), so it holds for the
//   whole attempt, as the `attempting` window of the attempt abilities did (#1956);
// - `facingDilemma`: a dilemma is faced, `facedDilemmaOf`: from the reveal of the top card of the stack in `'face'`
//   (3.h) until it leaves the top of the stack, "until the end of step 4.a";
// - `checkingRequirements`: the stack of an attempt in `'face'` is empty, "it is time to complete the mission" (5),
//   and "(When/While) … checking … mission requirements" text may be used until the end of the attempt (5.b). Its
//   responses answer `checkingRequirementsEventOf` (`gameEvents.ts`, #2672), at the step `attempt.checkingRequirements`,
//   which no entry gives, so the step read here stays the last one an entry reached.
// - `inCombat`: a combat a card's text began (#2649, Other Important Rules › Combat, pp. 13–14) is in progress, from its
//   begin until its end stops the personnel involved, read from the records of the effect in progress
//   (`combatInProgressOf`), with those personnel.
// - `inEngagement`: an engagement between ships a card's text began (#2650, Other Important Rules › Engagements, p. 14)
//   is in progress, read the same way, with its ships and the personnel aboard them.
//
// It imports no React.

import type { Span, TimingEvent } from '../../../lib/cards/model';
import { stepOfEvent, type GameEvent } from '../../../lib/triggers/model';
import { aboutToDrawEventOf, drawnDilemmasEventOf, gameEventsOf } from './gameEvents';
import type { RecordEntry } from './game/record/entries';
import { effectiveRecord } from './game/record/facts';
import { combatInProgressOf } from './game/combat';
import { lastActionEntry } from './triggers';
import { attemptingCards, facedDilemmaOf, type TableState, type TurnSegment } from './tableReducer';

/** A span that holds, with its subjects. */
export type SpanHold =
  | { span: 'attemptingMission'; missionIndex: number; shipId?: string; personnel: string[] }
  | { span: 'facingDilemma'; missionIndex: number; dilemmaId: string }
  | { span: 'checkingRequirements'; missionIndex: number }
  | { span: 'inCombat'; missionIndex: number; shipId?: string; personnel: string[] }
  | { span: 'inEngagement'; missionIndex: number; ships: string[]; personnel: string[] };

export interface Timing {
  turn: number;
  segment: TurnSegment;
  /** The step the game last reached, or null before the first event. */
  step: TimingEvent | null;
  spans: SpanHold[];
}

/**
 * The combats and engagements in progress on `table` (#2649, #2650), one for each effect in progress whose records hold
 * a begin and no end.
 */
function combatSpansOf(table: TableState): SpanHold[] {
  const effect = table.effect;
  const records = [
    effect?.order?.steps,
    effect?.trigger?.steps,
    ...(effect?.plays ?? []).map((p) => p.steps),
    ...(effect?.resolving ?? []).map((r) => r.steps),
  ];
  return records.flatMap((steps): SpanHold[] => {
    const begin = steps ? combatInProgressOf(steps) : null;
    if (!begin) return [];
    if (begin.ships) {
      // The personnel aboard the involved ships now, those of the begin first.
      const crews = table.missions[begin.missionIndex]?.ships.filter((s) => begin.ships!.includes(s.id)) ?? [];
      const aboard = crews.flatMap((s) => (s.crew ?? []).filter((c) => c.card?.type === 'personnel').map((c) => c.id));
      const personnel = [...new Set([...begin.involved, ...aboard])];
      return [{ span: 'inEngagement', missionIndex: begin.missionIndex, ships: begin.ships, personnel }];
    }
    const ship = table.missions[begin.missionIndex]?.ships.find((s) => (s.crew ?? []).some((c) => begin.involved.includes(c.id)));
    return [{ span: 'inCombat', missionIndex: begin.missionIndex, ...(ship ? { shipId: ship.id } : {}), personnel: begin.involved }];
  });
}

/** The spans that hold on `table`: they read the attempt in progress, and the combats of the effects in progress. */
export function spansOf(table: TableState): SpanHold[] {
  const { attempt } = table;
  if (!attempt) return combatSpansOf(table);
  const { missionIndex, shipId } = attempt;
  const row = attemptingCards(table, missionIndex, shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => c.id);
  const spans: SpanHold[] = [{ span: 'attemptingMission', missionIndex, ...(shipId !== undefined ? { shipId } : {}), personnel }];
  const faced = facedDilemmaOf(table);
  if (faced) spans.push({ span: 'facingDilemma', missionIndex, dilemmaId: faced.id });
  if (attempt.phase === 'face' && table.dilemmaStack.length === 0) spans.push({ span: 'checkingRequirements', missionIndex });
  return [...spans, ...combatSpansOf(table)];
}

/** Whether `span` holds; with no span, a "While" whose condition alone gates it, always. */
export const spanHolds = (spans: readonly SpanHold[], span: Span | undefined): boolean =>
  span === undefined || spans.some((s) => s.span === span);

// The step an entry's events reached: its last event's, but for a change of segment that comes with another event,
// which is the step (the next turn ends a segment and starts the next after `turn.start`; the discard segment starts
// before `turn.end`).
function stepOfEvents(events: GameEvent[]): TimingEvent | null {
  const steps = events.map(stepOfEvent);
  const main = steps.filter((s) => s !== 'segment.started' && s !== 'segment.ended');
  return (main.length ? main : steps).at(-1) ?? null;
}

/**
 * Where the game is (#2005): the turn and its segment, the step of the last action entry of the effective log, and the
 * spans. The step is read as the trigger offers read their events, from the last action (`lastActionEntry`) and the
 * table now, so it is null when that action is no step of a sequence (a move by hand, a change of the attempt's phase,
 * the end of the attempt); the spans still say where the attempt is. An earlier entry is not read again: the table
 * now no longer shows what it did (a revealed dilemma that left the top of the stack).
 */
export function timingOf(log: RecordEntry[], table: TableState): Timing {
  const effective = effectiveRecord(log);
  const at = lastActionEntry(effective);
  const reached = at >= 0 ? stepOfEvents(gameEventsOf(effective[at], table, effective[at - 1])) : null;
  // After the start (1.b), an attempt with no dilemma drawn yet is in step 2.a (#2151).
  // A solo attempt whose draw is done and whose stack is not begun is in step 2.c (#2657).
  const step =
    reached === 'attempt.begins' && aboutToDrawEventOf(table)
      ? 'attempt.aboutToDrawDilemmas'
      : (reached === null || reached === 'attempt.begins') && drawnDilemmasEventOf(table, effective)
        ? 'attempt.drawnDilemmas'
        : reached;
  return { turn: table.turn, segment: table.segment, step, spans: spansOf(table) };
}
