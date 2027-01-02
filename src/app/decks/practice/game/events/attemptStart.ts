// The game half of the start of an attempt (#3298, batch 5 of #3184): its reader of the log, and the windows of steps
// 2.a and 2.c, which no entry gives. The data half, the shapes and the specs, is
// `src/lib/triggers/events/attemptStart.ts`. A new fact on an event changes the shape there and the reader here. No
// trigger's cost reads a group of these kinds, so the module has no `costGroup`, and no effect record gives one, so it has
// no `fromRecord`.

import { attemptStartSpecs } from '../../../../../lib/triggers/events/attemptStart';
import type { GameEvent, GameEventCard, GameEventOf } from '../../../../../lib/triggers/model';
import type { RecordEntry } from '../record/entries';
import { attemptingCards, findInstanceAnywhere, type TableState } from '../../tableReducer';
import { nameOf, type GameEventModule } from './shared';

type AttemptStartEvent = GameEventOf<'attemptStarted' | 'aboutToDrawDilemmas' | 'dilemmasDrawn' | 'dilemmasChosen'>;

// The start of an attempt: the slot and the ship from the attempt in progress, or, after it ended, the slot of the
// mission's name with no ship; the attempting personnel only while it is in progress.
export function attemptEvent(table: TableState, mission: string, bot: boolean): GameEvent {
  const { attempt } = table;
  const missionIndex = attempt ? attempt.missionIndex : table.missions.findIndex((s) => s.mission && nameOf(s.mission) === mission);
  const row = attempt ? (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? []) : [];
  const shipId = attempt?.shipId;
  return {
    kind: 'attemptStarted',
    missionIndex,
    ...(shipId !== undefined ? { shipId } : {}),
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => c.id),
    ...(bot ? { bot: true as const } : {}),
  };
}

/**
 * Step 2.e of an attempt (#2176): "e. "When . . . (choose/chosen) dilemmas" triggers process." after "d. Opponent selects
 * any number (0 or more) of dilemmas from those drawn, uses them to form the dilemma stack, and places the rest face up
 * on the bottom of the dilemma pile." (Rulebook v4, Glossary › attempting missions, p. 16). The chosen dilemmas are the
 * stack. The unchosen ones are the ids the entry recorded, each found where it is now, so a response that moves one
 * leaves the event as it was; an entry from before #2176 recorded none. It fires with no unchosen dilemma too: the step
 * still happens.
 */
export function chosenEvent(table: TableState, mission: string, unchosen: unknown, bot: boolean): GameEvent {
  const missionIndex = table.attempt
    ? table.attempt.missionIndex
    : table.missions.findIndex((s) => s.mission && nameOf(s.mission) === mission);
  const ids = Array.isArray(unchosen) ? unchosen.filter((id): id is string => typeof id === 'string') : [];
  const card = (id: string): GameEventCard => {
    const found = findInstanceAnywhere(table, id);
    return { id, name: found ? nameOf(found.instance) : '' };
  };
  return {
    kind: 'dilemmasChosen',
    missionIndex,
    chosen: table.dilemmaStack.map((c) => ({ id: c.id, name: nameOf(c) })),
    unchosen: ids.map(card),
    ...(bot ? { bot: true as const } : {}),
  };
}

/**
 * Step 2.a of the attempt in progress (#2151), or null: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
 * triggers process. b. Opponent draws dilemmas from his or her dilemma pile equal to the number announced (plus or
 * minus any modifiers, minimum 0)." (Rulebook v4, Glossary › attempting missions, p. 16). It holds while the attempt
 * is in the dilemma choice and no dilemma is drawn for it yet: the first draw of a solo choice, or the bot's draw
 * (`botAttempt`, `botDrawDilemmas`), ends it. It carries the attempt's draw and spend as they stand, which a 2.a
 * response changes, and is derived, never stored, so an undo and a reload restore an attempt waiting in it.
 */
export function aboutToDrawEventOf(table: TableState): GameEvent | null {
  const attempt = table.attempt;
  if (!attempt || attempt.phase !== 'choose' || attempt.drawn !== 0) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return {
    kind: 'aboutToDrawDilemmas',
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) })),
    draw: attempt.draw,
    spend: attempt.spend,
    ...(attempt.botSpend !== undefined ? { bot: true as const } : {}),
    step: attemptStartSpecs.aboutToDrawDilemmas.step,
  };
}

/**
 * Step 2.c of a solo attempt (#2657), or null: "b. Opponent draws dilemmas from his or her dilemma pile equal to the
 * number announced … c. "When . . . drawn dilemmas" triggers process. d. Opponent selects any number (0 or more) of
 * dilemmas from those drawn, uses them to form the dilemma stack" (Rulebook v4, Glossary › attempting missions, p. 16).
 * In a game with no bot the player draws for the attempt, one tap at a time, so the step holds once the draw is done:
 * the attempt is in its choice, its `drawn` has reached its `draw` or the dilemma pile is empty, and no `move` since the
 * attempt began took a card out of the dilemma hand, which begins 2.d. "You may use game text that works when you have
 * "drawn dilemmas" even if you drew 0 dilemmas or 1 dilemma." (Glossary › dilemmas, p. 17), so a draw of 0 opens it too.
 * A bot game's draw gives its own event (`botAttempt`, `botDrew`). The event carries the count and the dilemmas of the
 * dilemma hand, "those dilemmas". Derived, never stored, so an undo and a reload restore an attempt waiting in it.
 */
export function drawnDilemmasEventOf(table: TableState, log: RecordEntry[]): GameEventOf<'dilemmasDrawn'> | null {
  const attempt = table.attempt;
  if (!attempt || attempt.botSpend !== undefined || attempt.phase !== 'choose') return null;
  if (attempt.drawn < attempt.draw && table.dilemmaPile.length > 0) return null;
  const start = log.findLastIndex((e) => e.kind === 'attemptStarted' || e.kind === 'botAttempt');
  const chose = log
    .slice(start + 1)
    .some((e) => e.kind === 'move' && Array.isArray(e.moves) && e.moves.some((m) => m?.from?.kind === 'dilemmaHand'));
  if (chose) return null;
  return {
    kind: 'dilemmasDrawn',
    count: attempt.drawn,
    missionIndex: attempt.missionIndex,
    dilemmas: table.dilemmaHand.map((c) => ({ id: c.id, name: nameOf(c) })),
    step: attemptStartSpecs.dilemmasDrawn.step,
  };
}

/**
 * The events of an attempt's start, its bot's draw and its move to facing, in that order: the start, the draw, the
 * choice.
 */
function attemptStartEvents(entry: RecordEntry, table: TableState): GameEvent[] {
  switch (entry.kind) {
    case 'attemptStarted':
      return [attemptEvent(table, entry.mission, entry.bot === true)];
    case 'botAttempt':
      return [
        attemptEvent(table, entry.mission, true),
        { kind: 'dilemmasDrawn', count: typeof entry.drew === 'number' ? entry.drew : 0, bot: true },
        chosenEvent(table, entry.mission, entry.unchosen, true),
      ];
    case 'botDrew':
      return [
        { kind: 'dilemmasDrawn', count: typeof entry.drew === 'number' ? entry.drew : 0, bot: true },
        chosenEvent(table, entry.mission, entry.unchosen, true),
      ];
    case 'attemptPhase':
      // A solo game's move to facing is 2.d (#2176); a move back to the choice gives nothing, and a bot game's
      // stack was chosen at its Start.
      return entry.phase === 'face' && table.attempt?.botSpend === undefined
        ? [chosenEvent(table, entry.mission, entry.unchosen, false)]
        : [];
    default:
      return [];
  }
}

export const attemptStartModule: GameEventModule<AttemptStartEvent> = {
  fromEntry: (entry, table) => attemptStartEvents(entry, table),
};
