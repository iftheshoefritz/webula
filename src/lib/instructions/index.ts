// The registry of the data halves of the instruction kinds (#3219, #3167, #3246). Every kind of `Instruction` has a
// module in this folder, its data half, and one entry here; its game half is in `game/instructions/`, with one entry in
// that registry. A new kind is a data half, a game half and one entry in each registry: a member of `Instruction` with
// no entry is a type error at `INSTRUCTION_SPECS`. The places across kinds, such as `isAutomaticInstruction` in
// `src/lib/effectSteps.ts`, ask the registry.

import type { Instruction } from '../effectSteps';
import { destroySpec } from './destroy';
import { discardSpec } from './discard';
import { drawSpec } from './draw';
import { killSpec } from './kill';
import { stopSpec } from './stop';
import { unstopSpec } from './unstop';
import { loseSpec } from './lose';
import { forbidSpec } from './forbid';
import { returnSpec } from './return';
import { removeFromGameSpec } from './removeFromGame';
import { scoreSpec } from './score';
import { revealSpec } from './reveal';
import { examineSpec } from './examine';
import { shuffleSpec } from './shuffle';
import { combatSpec } from './combat';
import { joinSpec } from './join';
import { preventEngagementSpec } from './preventEngagement';
import { flipMissionSpec } from './flipMission';
import { beginSegmentSpec } from './beginSegment';
import { flipPileSpec } from './flipPile';
import { restoreRangeSpec } from './restoreRange';
import { endAttemptSpec } from './endAttempt';
import { unrevealedDilemmaSpec } from './unrevealedDilemma';
import { changeDrawSpec } from './changeDraw';
import { changeSpendSpec } from './changeSpend';
import { playAsIfInHandSpec } from './playAsIfInHand';
import { nameCardSpec } from './nameCard';
import { removeDamageSpec } from './removeDamage';
import { chooseValueSpec } from './chooseValue';
import { takeSpec } from './take';
import { modifySpec } from './modify';
import { downloadSpec } from './download';
import { chooseOneSpec } from './chooseOne';
import { searchDilemmaPileSpec } from './searchDilemmaPile';
import { takeNamedDilemmasSpec } from './takeNamedDilemmas';
import { exchangeSpec } from './exchange';
import { placeSpec } from './place';

/** What the data half of an instruction kind answers for the questions across kinds. */
export interface InstructionSpec<I extends Instruction> {
  /**
   * Whether the instruction runs on its own, with no input of the player, so it joins the stage of the instruction
   * before it (`isAutomaticInstruction`, `effectStages`). False: it leads a stage of its own.
   */
  follows: (i: I) => boolean;
}

/** The spec of each kind, one entry each: a kind with no entry is a type error here. */
export const INSTRUCTION_SPECS: { [K in Instruction['kind']]: InstructionSpec<Extract<Instruction, { kind: K }>> } = {
  draw: drawSpec,
  discard: discardSpec,
  kill: killSpec,
  destroy: destroySpec,
  stop: stopSpec,
  unstop: unstopSpec,
  lose: loseSpec,
  forbid: forbidSpec,
  score: scoreSpec,
  return: returnSpec,
  removeFromGame: removeFromGameSpec,
  reveal: revealSpec,
  examine: examineSpec,
  shuffle: shuffleSpec,
  combat: combatSpec,
  join: joinSpec,
  preventEngagement: preventEngagementSpec,
  flipMission: flipMissionSpec,
  beginSegment: beginSegmentSpec,
  flipPile: flipPileSpec,
  restoreRange: restoreRangeSpec,
  endAttempt: endAttemptSpec,
  unrevealedDilemma: unrevealedDilemmaSpec,
  changeDraw: changeDrawSpec,
  changeSpend: changeSpendSpec,
  playAsIfInHand: playAsIfInHandSpec,
  nameCard: nameCardSpec,
  removeDamage: removeDamageSpec,
  chooseValue: chooseValueSpec,
  take: takeSpec,
  modify: modifySpec,
  download: downloadSpec,
  chooseOne: chooseOneSpec,
  searchDilemmaPile: searchDilemmaPileSpec,
  takeNamedDilemmas: takeNamedDilemmasSpec,
  exchange: exchangeSpec,
  place: placeSpec,
};

/**
 * Whether the code knows `i`'s kind. It tests the registry's own keys, so a kind of a saved game that the code no longer
 * knows, or a name such as `toString`, is not known, and each place gives it its fixed result (`unhandledKind.ts`).
 */
export const isKnownInstruction = (i: { kind: string }): boolean => Object.prototype.hasOwnProperty.call(INSTRUCTION_SPECS, i.kind);

/** The spec of an instruction's kind. */
export const specOf = <I extends Instruction>(i: I): InstructionSpec<I> =>
  INSTRUCTION_SPECS[i.kind as I['kind']] as unknown as InstructionSpec<I>;
