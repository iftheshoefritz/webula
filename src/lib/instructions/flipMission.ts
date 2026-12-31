// The data half of the instruction kind `flipMission` (#3227, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/flipMission.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a flip of a mission from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { InstructionSpec } from './index';

/**
 * "Flip this mission." (#2189, Meridian, Neutral Sector): the mission card of the trigger's source slot turns over, as
 * the table's `flipMission` action turns it. It needs no input, so a take runs it at once.
 */
export interface FlipMissionInstruction {
  kind: 'flipMission';
}

export const flipThisMission = (): FlipMissionInstruction => ({ kind: 'flipMission' });

export const flipMissionSpec: InstructionSpec<FlipMissionInstruction> = {
  follows: () => true,
};
