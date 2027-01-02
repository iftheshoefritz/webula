// The game half of the instruction kind `place` (#3231, #3167): its run, its prompt, and its records with each record's
// check and log text. Its data half is `src/lib/instructions/place.ts`. It is a folder, split by the place's selector
// (`PlaceOf`), as `placeRecordName` splits its records: one module for each family of selectors, which owns its run, its
// prompt and the records it writes first.
// - `hand.ts`: the cards of the hand (`fromHand`); `bottom`, `handOnThis`, `cardsBeneath` and `atHeadquarters`.
// - `source.ts`: the cards of a source (`fromSource`, `pickedFromSource`) and the placed ship's crew (`placedShipCrew`);
//   `fromBotBrig`.
// - `inPlay.ts`: the cards in play of a selector (`selected`); `inPlayOnThis`, `inPlayToDiscard` and `inPlayToDeck`.
// - `dilemmas.ts`: the overcome dilemma, the top of the dilemma pile, the unchosen dilemmas and the cards revealed this
//   way; `overcomeToPile`, `dilemmasBeneath` and `unchosenOnThis`.
// - `ships.ts`: the cost's ship and the player's ship (`costShip`, `yourShip`); `place`.
// - `deckTop.ts`: the card itself, the top of the draw deck and the cards set aside; `beneath` and `topOnThis`.
// - `atOneMission.ts`: the cards at one mission, aboard a ship there.
// - `shipToShip.ts`: the cards of one ship's crew, aboard another ship at any mission.
// `run.ts` holds the record name, `runPlace`, which hands each place to its selector's module, and the run in a stage;
// `missionPick.ts` the prompt of a mission the player picks, which each selector's prompt asks first.
//
// A record name that several selectors write is owned once, and its check and clauses read every variant. The record
// `fromDiscard`, which a place of a source's picks into the draw deck writes (#2359), is `take`'s
// (`game/instructions/take.ts`): this half names it in `recordName` through the second type parameter of
// `InstructionRunner`, and does not list it in `records`. `placedEventsOf` (`gameEvents.ts`) reads the records back as
// the place event.
//
// The destinations that other modules share, such as the headquarters destinations and a download's, are in
// `game/placeTo.ts`, which is no kind's half.

import { placeNeedsNoPick, type PlaceInstruction } from '../../../../../../lib/effectSteps';
import type { ResolveStep } from '../../../ResolvingPanel';
import type { InstructionRunner, PromptContext } from '../stage';
import { atOneMissionPrompt } from './atOneMission';
import { deckTopPrompt, deckTopRecords, type DeckTopRecord } from './deckTop';
import { dilemmasPrompt, dilemmasRecords, type DilemmasRecord } from './dilemmas';
import { handPrompt, handRecords, type HandRecord } from './hand';
import { inPlayPrompt, inPlayRecords, type InPlayRecord } from './inPlay';
import { placeRecordName, runPlaceStage } from './run';
import { shipToShipPrompt } from './shipToShip';
import { shipsPrompt, shipsRecords, shipsRoll, type ShipRecord } from './ships';
import { sourcePrompt, sourceRecords, type SourceRecord } from './source';

export { placeRecordName, runPlace, type PlacePick } from './run';
export { drawnCountOf, withDrawnCount } from './hand';
export { atOneMissionCandidates, atOneMissionShips } from './atOneMission';
export { shipToShipCandidates, shipToShipTargets } from './shipToShip';
export { pickedFromSourceCandidates, placedShipCrewCandidates } from './source';

/** The records of the stages a place leads, one member for each name it owns. */
export type PlaceRecord = HandRecord | SourceRecord | InPlayRecord | DilemmasRecord | ShipRecord | DeckTopRecord;

/** The prompt of a place stage (`stageView`): the prompt of the module of its selector. */
function placePrompt(step: PlaceInstruction, ctx: PromptContext): ResolveStep | undefined {
  switch (step.of.kind) {
    case 'atOneMission':
      return atOneMissionPrompt(step, ctx);
    case 'shipToShip':
      return shipToShipPrompt(step, ctx);
    case 'fromHand':
      return handPrompt(step, ctx);
    case 'fromSource':
    case 'pickedFromSource':
    case 'placedShipCrew':
      return sourcePrompt(step, ctx);
    case 'selected':
      return inPlayPrompt(step, ctx);
    case 'overcomeDilemma':
    case 'dilemmaPileTop':
    case 'unchosenDilemmas':
    case 'revealedThisWay':
      return dilemmasPrompt(step, ctx);
    case 'costShip':
    case 'yourShip':
      return shipsPrompt(step, ctx);
    case 'thisCard':
    case 'drawDeckTop':
    case 'setAside':
      return deckTopPrompt(step, ctx);
  }
}

export const placeRunner: InstructionRunner<PlaceInstruction, PlaceRecord, 'fromDiscard'> = {
  recordName: placeRecordName,
  // A trigger's place runs with no panel when it needs no pick (#2316).
  leadsWithoutInput: placeNeedsNoPick,
  run: runPlaceStage,
  prompt: placePrompt,
  // The warnings of a place of a ship at a different mission (#3283).
  roll: (step, table, action, stage) =>
    (step.of.kind === 'costShip' || step.of.kind === 'yourShip') && stage.steps[0] === step
      ? shipsRoll(step, table, action, stage)
      : undefined,
  records: {
    ...handRecords,
    ...sourceRecords,
    ...inPlayRecords,
    ...dilemmasRecords,
    ...shipsRecords,
    ...deckTopRecords,
  },
};
