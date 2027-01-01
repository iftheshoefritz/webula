// The data half of the event kind `shipMoved` (#3257, batch 1 of #3184): its shape, its spec and the filters of the
// "When … moves" triggers (#2153, part A of #2091). The game half, the reader of the log and the cost group, is
// `src/app/decks/practice/game/events/shipMoved.ts`. A new filter changes this file and the card definition that uses
// it; a new fact on the event changes this file's shape and the game half's reader.
//
// `shipMoved`: a ship of the player's moved by the Move a Ship order (#2153), after it is at its destination: the ship,
// and the mission it left and the one it reached, each with its quadrant and whether it is a headquarters. A ship moved
// as a fix of the table gives none (`shipMovedEvents` of the game half). "This order allows you to move your ship from
// one mission to another." (2. Execute Orders › Order – Move a Ship, p. 10)
//
// The rows are in the card definitions (`src/lib/cards/`); the filters name no card.

import type { ViewMission } from '../../tableView';
import type { GameEventCard, GameEventOf, TriggerContext, TriggerEvent } from '../model';
import type { EventSpec } from './contract';

/** One end of a ship's move (#2153): the mission slot, its quadrant, and whether it is a headquarters mission. */
export interface ShipMoveEnd {
  missionIndex: number;
  quadrant: string;
  headquarters: boolean;
}

/** The shape of a `shipMoved` event, the row of `EventBodyOf` (`index.ts`). */
export interface ShipMovedEvent {
  kind: 'shipMoved';
  ship: GameEventCard;
  from: ShipMoveEnd;
  to: ShipMoveEnd;
}

/** Its spec: the step of a ship's move, the moved ship, and its destination's slot. */
export const shipMovedSpec: EventSpec<GameEventOf<'shipMoved'>> = {
  step: 'ship.moved',
  subjects: (e) => [e.ship],
  missionIndex: (e) => e.to.missionIndex,
};

type MovedFilter = NonNullable<TriggerEvent<'shipMoved'>['where']>;

/** The mission of one end of the move, as the view holds it now. */
export const moveEndMission = (end: ShipMoveEnd, { view }: TriggerContext): ViewMission | undefined => view.missions[end.missionIndex];

/** "moves to this mission": the destination is the source's slot. */
export const movesToHere: MovedFilter = (event, { sourceSlot }) => sourceSlot !== undefined && event.to.missionIndex === sourceSlot.index;

/** "moves from this mission", "your ship here moves": the ship left the source's slot. */
export const movesFromHere: MovedFilter = (event, { sourceSlot }) =>
  sourceSlot !== undefined && event.from.missionIndex === sourceSlot.index;

/** "moves to a non-headquarters mission". */
export const movesToNonHeadquarters: MovedFilter = (event) => !event.to.headquarters;

/** "moves from a headquarters mission". */
export const movesFromHeadquarters: MovedFilter = (event) => event.from.headquarters;

/** "moves to a mission in a different quadrant": the two ends' quadrants differ. */
export const movesToDifferentQuadrant: MovedFilter = (event) => event.from.quadrant !== event.to.quadrant;

/** "moves to a mission" that passes `test`, read from the view. */
export const movesTo =
  (test: (mission: ViewMission, event: GameEventOf<'shipMoved'>) => boolean): MovedFilter =>
  (event, context) => {
    const mission = moveEndMission(event.to, context);
    return !!mission && test(mission, event);
  };

/** "moves from a mission" that passes `test`, read from the view. */
export const movesFrom =
  (test: (mission: ViewMission, event: GameEventOf<'shipMoved'>) => boolean): MovedFilter =>
  (event, context) => {
    const mission = moveEndMission(event.from, context);
    return !!mission && test(mission, event);
  };

/** "if it is complete": the mission reached is complete. */
export const destinationComplete: MovedFilter = movesTo((m) => m.completed);

/** "if it is incomplete": the mission reached is not complete. */
export const destinationIncomplete: MovedFilter = movesTo((m) => !m.completed);

/** Every filter passes. */
export const allOf =
  (...filters: MovedFilter[]): MovedFilter =>
  (event, context) =>
    filters.every((f) => f(event, context));
