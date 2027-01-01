// The place of a ship (#3231): the ship the order's cost recorded (`costShip`, #2021, #2347) and the player's ship of a
// test (`yourShip`, #2559), of the game half of `place` (`game/instructions/place/`): their run, their prompt and the
// record they own, `place`.

import type { PlaceInstruction } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import { affiliationLabel } from '../../../keptAffiliation';
import { placeShipMissionsOf, yourShipCandidates } from '../../../orders';
import { isRuleWarning, ruleWarningsOf, ruleWarningText, type RuleWarning } from '../../../playRules';
import type { TableState } from '../../../tableReducer';
import { moveCards } from '../../move';
import { cardName } from '../../record/entryFor';
import type { EffectStepAction, PromptContext, RecordSpec, RollStage } from '../stage';
import { missionPickPrompt } from './missionPick';
import type { PlaceArgs, PlaceRan } from './run';

/**
 * A place of a ship to a ship row: the cost's ship (`costShip`, #2347) or the player's (`yourShip`, #2559): the table
 * after it and its record (`runPlace`), or null for another pair.
 */
export function runShipsPlace(args: PlaceArgs): PlaceRan | null {
  const { table, pick, pair } = args;
  if (pair === 'costShip>shipRow' || pair === 'yourShip>shipRow') {
    // Geordi La Forge Battleship Engineer (#2021), Exceed Engine Output's picked ship (#2559): the ship, with its crew and the cards on it, to the ship row of the
    // picked mission. A placement is no move, so the ship's used Range stays as it was. With no ship or no mission the
    // stage takes no mission and places nothing.
    if (!pick || !('ship' in pick)) return null;
    const { ship, missions, missionIndex, ruleWarnings } = pick;
    if (!ship || !missions.length) return missionIndex === undefined ? { table, record: { step: 'place' } } : null;
    if (typeof missionIndex !== 'number' || !missions.includes(missionIndex)) return null;
    const moved = moveCards(table, [ship], { to: { zone: 'shipRow', missionIndex } });
    if (!moved) return null;
    const placed: TableState = { ...moved };
    if (table.rangeUsed) placed.rangeUsed = table.rangeUsed;
    else delete placed.rangeUsed;
    // A ship of `yourShip` (#2674): its id too, for a place of its crew in a later stage (`placedShipCrew`).
    return {
      table: placed,
      record: {
        step: 'place',
        ship: cardName(table, ship),
        mission: cardName(placed, placed.missions[missionIndex].mission!.id),
        ...(pair === 'yourShip>shipRow' ? { shipId: ship } : {}),
        ...(ruleWarnings?.length ? { warnings: [...ruleWarnings] } : {}),
      },
    };
  }
  return null;
}

/**
 * The warnings of a place of the cost's ship or of the player's ship at a different mission (#3283), under "Check
 * uniqueness and limits" (`checkRules`): a card placed on the ship that forbids it, such as Chaotic Space. The place
 * still lands; the action carries them so undo, redo and a reload keep them, as a download's do (#3229).
 */
export function shipsRoll(
  step: PlaceInstruction,
  table: TableState,
  action: EffectStepAction,
  stage: RollStage,
): EffectStepAction | undefined {
  if (!stage.checkRules || action.ruleWarnings || step.to.kind !== 'shipRow') return undefined;
  const { subject } = stage;
  const shipId =
    step.of.kind === 'costShip'
      ? subject?.kind === 'order'
        ? subject.pending.ship
        : undefined
      : step.of.kind === 'yourShip'
        ? action.shipId
        : undefined;
  const ship = table.missions.flatMap((s) => s.ships).find((c) => c.id === shipId);
  if (!ship) return undefined;
  const missionIndex =
    step.to.attempted && action.missionIndex === undefined ? placeShipMissionsOf(table, step.to, ship.id)[0] : action.missionIndex;
  if (typeof missionIndex !== 'number') return undefined;
  const warnings = ruleWarningsOf(table, ship, { zone: 'shipRow', missionIndex }, false);
  return warnings.length ? { ...action, ruleWarnings: warnings } : undefined;
}

/** The prompt of a place of the cost's ship or of the player's ship. */
export function shipsPrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  const to = step.to;
  const { table, send } = ctx;
  if (to.kind === 'shipRow' && step.of.kind === 'yourShip') {
    // Exceed Engine Output (#2559): the player picks one of their ships with an Engineer aboard, then the mission.
    const ships = yourShipCandidates(table, step.of);
    const missionsOf = (shipId: string) =>
      placeShipMissionsOf(table, to, shipId).map((index) => ({ index, mission: table.missions[index].mission! }));
    return {
      step: 'placeShip',
      ...(ships.length === 1 ? { ship: ships[0] } : {}),
      ships,
      shipText: step.of.text,
      missionsOf,
      atText: to.atText,
      missions: ships.length === 1 ? missionsOf(ships[0].id) : [],
      onPlace: (missionIndex, shipId) =>
        send({ ...(missionIndex === undefined ? {} : { missionIndex }), ...(shipId === undefined ? {} : { shipId }) }),
    };
  }
  const picked = missionPickPrompt(step, ctx);
  if (picked) return picked;
  return undefined;
}

/**
 * A ship placed at a mission (#2021): the ship's name and the mission's; neither when the instruction had no effect.
 * Exceed Engine Output (#2559): the event then placed on that ship, `eventOnShip`.
 * `shipId` (#2674): the ship's id, of a ship of `yourShip`, which a place of its crew in a later stage reads.
 * `becomes` (#3056, Joaquin Superhuman Lieutenant): the affiliation the ship now keeps, from a ship of the discard pile.
 */
/** `warnings` (#3283): the rules the place broke (`shipsRoll`), which `entryRuleWarnings` reads. */
export type ShipRecord = {
  step: 'place';
  ship?: string;
  mission?: string;
  eventOnShip?: string;
  shipId?: string;
  becomes?: string;
  warnings?: RuleWarning[];
};

// `place` is written by a place of a source's picks to a ship row too (#3056), and owned here once.
export const shipsRecords: { place: RecordSpec<ShipRecord> } = {
  place: {
    isValid: (s) =>
      s.ship === undefined
        ? s.mission === undefined && s.eventOnShip === undefined && s.shipId === undefined
        : typeof s.ship === 'string' &&
          typeof s.mission === 'string' &&
          (s.eventOnShip === undefined || typeof s.eventOnShip === 'string') &&
          (s.shipId === undefined || typeof s.shipId === 'string') &&
          (s.becomes === undefined || (typeof s.becomes === 'string' && s.becomes !== '')) &&
          (s.warnings === undefined || (Array.isArray(s.warnings) && s.warnings.every(isRuleWarning))),
    clauses: (s) =>
      s.ship
        ? [
            // Chaotic Space (#3283): "placed Ship at Mission 2; Chaotic Space: this ship cannot move to …".
            `placed ${s.ship} at ${s.mission}${(s.warnings ?? []).map((w) => `; ${ruleWarningText(w)}`).join('')}`,
            ...(s.eventOnShip ? [`placed ${s.eventOnShip} on ${s.ship}`] : []),
            // Joaquin Superhuman Lieutenant (#3056): "(it becomes [NA])".
            ...(s.becomes ? [`${s.ship} becomes ${affiliationLabel(s.becomes)}`] : []),
          ]
        : ['placed no ship'],
  },
};
