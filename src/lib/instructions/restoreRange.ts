// The data half of the instruction kind `restoreRange` (#3227, #3167): its types, its builders and its spec. The game half is
// `src/app/decks/practice/game/instructions/restoreRange.ts`. `src/lib/effectSteps.ts` re-exports this file, so a card
// definition imports a restore of Range from there as before.
//
// This file imports no value from `effectSteps.ts`, only types; a value it shares with other kinds is in `./shared`.

import type { DownloadTest } from '../effectSteps';
import type { InstructionSpec } from './index';

/**
 * "restore all Range your ships have used this turn" (#2823, Monac Shipyards Honor the Fallen): each ship of `of` has its
 * full Range again, its entry of the table's `rangeUsed` cleared, as `nextTurn` clears them all: "A portion of a ship's
 * Range is used each time you move it, and this Range is not restored until the end of your turn." (Execute Orders › Order –
 * Move a Ship, p. 10). Its selector is the ships the player commands that pass `test` when the instruction runs, or `eventInvolved`
 * (#3070, Maleth's "restore all Range those ships have used this turn"): the ships its trigger's `unstop` of the same
 * place reads, those the combat or the engagement of the event involved. It needs no input, so a take runs it at once.
 */
export interface RestoreRangeInstruction {
  kind: 'restoreRange';
  of: { kind: 'commandedShips'; test: DownloadTest[] } | { kind: 'eventInvolved' };
}

export const restoreRangeSpec: InstructionSpec<RestoreRangeInstruction> = {
  follows: () => true,
};
