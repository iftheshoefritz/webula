// The registry of the data halves of the instruction kinds (#3219, #3167). A kind is moved when it has a module in
// this folder and an entry here; every other kind is still handled by the `switch` of each place, such as
// `isAutomaticInstruction` in `src/lib/effectSteps.ts`, which runs over `Exclude<Instruction, MovedInstruction>`. So
// the type check still names each place a new kind must reach, and a kind cannot be both in the registry and in a
// `switch`.

import type { Instruction } from '../effectSteps';
import { destroySpec, type DestroyInstruction } from './destroy';
import { discardSpec, type DiscardInstruction } from './discard';
import { drawSpec, type DrawInstruction } from './draw';
import { killSpec, type KillInstruction } from './kill';
import { stopSpec, type StopInstruction } from './stop';
import { unstopSpec, type UnstopInstruction } from './unstop';
import { loseSpec, type LoseInstruction } from './lose';
import { forbidSpec, type ForbidInstruction } from './forbid';
import { returnSpec, type ReturnInstruction } from './return';
import { removeFromGameSpec, type RemoveFromGameInstruction } from './removeFromGame';
import { scoreSpec, type ScoreInstruction } from './score';
import { revealSpec, type RevealInstruction } from './reveal';
import { examineSpec, type ExamineInstruction } from './examine';
import { shuffleSpec, type ShuffleInstruction } from './shuffle';
import { combatSpec, type CombatInstruction } from './combat';
import { joinSpec, type JoinInstruction } from './join';
import { preventEngagementSpec, type PreventEngagementInstruction } from './preventEngagement';
import { flipMissionSpec, type FlipMissionInstruction } from './flipMission';
import { beginSegmentSpec, type BeginSegmentInstruction } from './beginSegment';
import { flipPileSpec, type FlipPileInstruction } from './flipPile';
import { restoreRangeSpec, type RestoreRangeInstruction } from './restoreRange';
import { endAttemptSpec, type EndAttemptInstruction } from './endAttempt';
import { unrevealedDilemmaSpec, type UnrevealedDilemmaInstruction } from './unrevealedDilemma';
import { changeDrawSpec, type ChangeDrawInstruction } from './changeDraw';
import { changeSpendSpec, type ChangeSpendInstruction } from './changeSpend';
import { playAsIfInHandSpec, type PlayAsIfInHandInstruction } from './playAsIfInHand';
import { nameCardSpec, type NameCardInstruction } from './nameCard';
import { removeDamageSpec, type RemoveDamageInstruction } from './removeDamage';
import { chooseValueSpec, type ChooseValueInstruction } from './chooseValue';
import { takeSpec, type TakeInstruction } from './take';
import { modifySpec, type ModifyEffectInstruction } from './modify';
import { downloadSpec, type DownloadInstruction } from './download';
import { chooseOneSpec, type ChooseOneInstruction } from './chooseOne';
import { searchDilemmaPileSpec, type SearchDilemmaPileInstruction } from './searchDilemmaPile';
import { takeNamedDilemmasSpec, type TakeNamedDilemmasInstruction } from './takeNamedDilemmas';
import { exchangeSpec, type ExchangeInstruction } from './exchange';
import { placeSpec, type PlaceInstruction } from './place';

/** What the data half of an instruction kind answers for the questions across kinds. */
export interface InstructionSpec<I extends Instruction> {
  /**
   * Whether the instruction runs on its own, with no input of the player, so it joins the stage of the instruction
   * before it (`isAutomaticInstruction`, `effectStages`). False: it leads a stage of its own.
   */
  follows: (i: I) => boolean;
}

/** The instruction kinds that live in their own modules. */
export type MovedInstruction =
  | DrawInstruction
  | DiscardInstruction
  | KillInstruction
  | DestroyInstruction
  | StopInstruction
  | UnstopInstruction
  | LoseInstruction
  | ForbidInstruction
  | ScoreInstruction
  | ReturnInstruction
  | RemoveFromGameInstruction
  | RevealInstruction
  | ExamineInstruction
  | ShuffleInstruction
  | CombatInstruction
  | JoinInstruction
  | PreventEngagementInstruction
  | FlipMissionInstruction
  | BeginSegmentInstruction
  | FlipPileInstruction
  | RestoreRangeInstruction
  | EndAttemptInstruction
  | UnrevealedDilemmaInstruction
  | ChangeDrawInstruction
  | ChangeSpendInstruction
  | PlayAsIfInHandInstruction
  | NameCardInstruction
  | RemoveDamageInstruction
  | ChooseValueInstruction
  | TakeInstruction
  | ModifyEffectInstruction
  | DownloadInstruction
  | ChooseOneInstruction
  | SearchDilemmaPileInstruction
  | TakeNamedDilemmasInstruction
  | ExchangeInstruction
  | PlaceInstruction;

/** The spec of each moved kind, one entry each: a moved kind with no entry is a type error here. */
export const INSTRUCTION_SPECS: { [K in MovedInstruction['kind']]: InstructionSpec<Extract<MovedInstruction, { kind: K }>> } = {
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
 * Whether `i` is of a moved kind. It tests the registry's own keys, so a kind of a saved game that the code no longer
 * knows, or a name such as `toString`, is not moved and reaches the `switch` as before.
 */
export const isMovedInstruction = (i: Instruction): i is MovedInstruction =>
  Object.prototype.hasOwnProperty.call(INSTRUCTION_SPECS, i.kind);

/** The spec of a moved instruction's kind. */
export const specOf = <I extends MovedInstruction>(i: I): InstructionSpec<I> =>
  INSTRUCTION_SPECS[i.kind as I['kind']] as unknown as InstructionSpec<I>;
