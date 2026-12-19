// The helpers of the "When … moves" triggers (#2153, part A of #2091): the filters of a `shipMoved` event, which the
// Move a Ship order gives once the ship is at its destination (2. Execute Orders › Order – Move a Ship, p. 10). The
// rows are in the card definitions (`src/lib/cards/`); the filters name no card.

import type { ViewMission } from '../../tableView';
import type { GameEventOf, ShipMoveEnd, TriggerContext, TriggerEvent } from '../model';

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
