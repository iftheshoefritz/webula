// The data half of the turn family (#3303, batch 9 of #3184): the shapes and the specs of the four kinds of the turn's
// start, its segments and its end, and the filters of the "At the start of …" and "At the end of your turn" rows (#1904,
// #2188). The game half, the reader of the log, is `src/app/decks/practice/game/events/turn.ts`. A new filter changes
// this file and the card definition that uses it; a new fact on an event changes this file's shape and the game half's
// reader.
//
// - `turnStarted`: the turn `turn` began, the first turn too, at Draw 7 (`first`) (Turn Sequence, p. 8);
// - `segmentStarted`, `segmentEnded`: the turn came to a segment, or left one;
// - `turnEnding`: the turn `turn` came to its discard segment, where "at the end of this turn" actions are done before
//   the turn ends and stopped cards unstop (#1946; "3. Discard Excess Cards", p. 13).
//
// The rows are in the card definitions (`src/lib/cards/`); the filters name no card.

import { isDamageCard } from '../../effectSteps';
import type { GameEventOf, GameEventSegment, TriggerEvent } from '../model';
import type { EventSpec } from './contract';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface TurnEventBodyOf {
  turnStarted: { kind: 'turnStarted'; turn: number; first?: true };
  turnEnding: { kind: 'turnEnding'; turn: number };
  segmentStarted: { kind: 'segmentStarted'; segment: GameEventSegment };
  segmentEnded: { kind: 'segmentEnded'; segment: GameEventSegment };
}

type TurnKind = keyof TurnEventBodyOf;

/** Their specs: the steps of the turn's start, its segments and its end; no subject and no mission. */
export const turnSpecs: { [K in TurnKind]: EventSpec<GameEventOf<K>> } = {
  turnStarted: { step: 'turn.start', subjects: () => [] },
  segmentStarted: { step: 'segment.started', subjects: () => [] },
  segmentEnded: { step: 'segment.ended', subjects: () => [] },
  turnEnding: { step: 'turn.end', subjects: () => [] },
};

/**
 * "At the start of your first turn" (#2149), an `event.where` of a `turnStarted` row: the event of Draw 7, which
 * carries `first`. The player of the solo table always takes turn 1 (`anyOpponentHasHadTurn` in `tableView.ts`).
 */
export const firstTurn: NonNullable<TriggerEvent<'turnStarted'>['where']> = (event) => event.first === true;

/** "At the start of each Execute Orders segment" (#2483): the `segmentStarted` event of the orders segment. */
export const executeOrdersStarts: NonNullable<TriggerEvent<'segmentStarted'>['where']> = (event) => event.segment === 'orders';

/**
 * "At the end of your first turn" (#2189), an `event.where` of a `turnEnding` row: the end of turn 1. The player of the
 * solo table always takes turn 1, as `firstTurn` reads it at the start of the turn (#2149).
 */
export const firstTurnEnding = (event: GameEventOf<'turnEnding'>): boolean => event.turn === 1;

/**
 * "Remove a Damage card from one of your ships here" (#2188), an `event.where` of a `turnEnding` row: a ship on the ship
 * row of the source's slot has a Damage card (`isDamageCard`) placed on it, so the row offers only a removal it can make.
 */
export const damagedShipHere: NonNullable<TriggerEvent<'turnEnding'>['where']> = (_event, context) =>
  !!context.sourceSlot?.ships.some((ship) => ship.placedOn.some((c) => isDamageCard(c.row)));
