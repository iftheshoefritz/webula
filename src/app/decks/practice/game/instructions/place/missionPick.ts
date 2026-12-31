// The prompt of a place to a mission the player picks (#3231), which each selector's prompt asks first, of the game half
// of `place` (`game/instructions/place/`).

import { beneathPickedMission, type PlaceInstruction } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { placeBeneathMissionsOf, placeShipMissionsOf } from '../../../orders';
import type { PromptContext } from '../stage';

/**
 * The prompt of a place to a mission the player picks, of any selector but a source's picks to a ship row: the ship row
 * of the cost's ship (#2347), or beneath a mission (#2491, #2734). It comes before each selector's own prompt, as it did
 * before the split by selector (#3231). Undefined for any other place.
 */
export function missionPickPrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const to = step.to;
  const { table, send, pendingOrder, pendingTrigger } = ctx;
  if (to.kind === 'shipRow' && step.of.kind !== 'pickedFromSource') {
    // Geordi La Forge Battleship Engineer (#2021, #2347): the ship his cost recorded, to a mission the player picks.
    const shipId = pendingOrder?.ship;
    const ship = shipId ? table.missions.flatMap((s) => s.ships).find((c) => c.id === shipId) : undefined;
    const missions = placeShipMissionsOf(table, to, shipId).map((index) => ({ index, mission: table.missions[index].mission! }));
    return {
      step: 'placeShip',
      ...(ship ? { ship } : {}),
      atText: to.atText,
      missions,
      onPlace: (missionIndex) => send(missionIndex === undefined ? {} : { missionIndex }),
    };
  }
  if (beneathPickedMission(to)) {
    // Playing by the Rules (#2491): the faced dilemma, the top card of the stack, beneath a mission the player
    // picks, the attempted mission by default. Ja'chuq (#2734): the top of the dilemma pile, face down until placed.
    const pileTop = step.of.kind === 'dilemmaPileTop';
    const top = pileTop ? table.dilemmaPile[0] : table.dilemmaStack[0];
    const missions = placeBeneathMissionsOf(table, to, pendingOrder?.id ?? pendingTrigger?.target.source).map((index) => ({
      index,
      mission: table.missions[index].mission!,
    }));
    return {
      step: 'placeShip',
      ...(top ? { ship: top } : {}),
      ...(pileTop
        ? {
            cardText:
              step.of.kind === 'dilemmaPileTop' && step.of.count > 1
                ? `the top ${step.of.count} cards of the bot's dilemma pile`
                : "the top card of the bot's dilemma pile",
          }
        : {}),
      beneath: true,
      atText: to.atText,
      missions,
      // The one mission of `here` (#2841) is picked already.
      ...(to.here ? { picked: missions[0]?.index } : table.attempt ? { picked: table.attempt.missionIndex } : {}),
      onPlace: (missionIndex) => send(missionIndex === undefined ? {} : { missionIndex }),
    };
  }
  return undefined;
}
