// The registry of the game halves of the instruction kinds (#3217, #3167). A moved kind has its data half in
// `src/lib/instructions/` and its game half in this folder, and an entry here; every other kind is still handled by
// the `switch` of each place (`runStage`, `stageNeedsNoInput`, `stageView`, `recordStepName`, `effectStageClauses`,
// `isEffectStepRecord`, `withShuffleOrders`), which runs over the kinds not moved. So the type check still names each
// place a new kind must reach, and a kind cannot be both in the registry and in a `switch`.
//
// The registry is read only inside functions, never at the top level of a module: `record/entries.ts` reads it and
// sits on an import path back to the halves, so a read at load time could run before a half is initialised.

import { isMovedInstruction, type MovedInstruction } from '../../../../../lib/instructions';
import type { Instruction } from '../../../../../lib/effectSteps';
import type { TableState } from '../../tableReducer';
import { destroyRunner, type DestroyRecord } from './destroy';
import { discardRunner, type DiscardRecord } from './discard';
import { drawRunner, type DrawRecord } from './draw';
import { killRunner, type KillRecord } from './kill';
import { stopRunner, type StopRecord } from './stop';
import { unstopRunner, type UnstopRecord } from './unstop';
import { loseRunner, type LoseRecord } from './lose';
import { forbidRunner, type ForbidRecord } from './forbid';
import { returnRunner, type ReturnRecord } from './return';
import { removeFromGameRunner, type RemoveRecord } from './removeFromGame';
import { scoreRunner, type ScoreRecord } from './score';
import { revealRunner, type RevealRecord } from './reveal';
import { examineRunner, type ExamineRecord } from './examine';
import { shuffleRunner, type ShuffleRecord } from './shuffle';
import type { EffectStepAction, InstructionRunner, RecordSpec, RollStage } from './stage';
import { combatRunner, type CombatRecord } from './combat';
import { joinRunner, type JoinRecord } from './join';
import { preventEngagementRunner, type PreventEngagementRecord } from './preventEngagement';
import { flipMissionRunner, type FlipMissionRecord } from './flipMission';
import { beginSegmentRunner, type BeginSegmentRecord } from './beginSegment';
import { flipPileRunner, type FlipPileRecord } from './flipPile';
import { restoreRangeRunner, type RestoreRangeRecord } from './restoreRange';
import { endAttemptRunner, type EndAttemptRecord } from './endAttempt';
import { unrevealedDilemmaRunner, type UnrevealedDilemmaRecord } from './unrevealedDilemma';
import { changeDrawRunner } from './changeDraw';
import { changeSpendRunner } from './changeSpend';
import { attemptChangeRecords, type AttemptChangeRecord } from './attemptChange';
import { playAsIfInHandRunner, type PlayAsIfInHandRecord } from './playAsIfInHand';
import { nameCardRunner, type NameCardRecord } from './nameCard';
import { removeDamageRunner, type RemoveDamageRecord } from './removeDamage';
import { chooseValueRunner, type ChooseValueRecord } from './chooseValue';
import { takeRunner, type FromDiscardRecord } from './take';
import { modifyRunner, type ModifyRecord } from './modify';
import { downloadRunner, type DownloadRecord } from './download';
import { chooseOneRunner, type OptionRecord } from './chooseOne';
import { searchDilemmaPileRunner, type SearchDilemmasRecord } from './searchDilemmaPile';
import { takeNamedDilemmasRunner, type TakeDilemmasRecord } from './takeNamedDilemmas';
import { exchangeRunner, type ExchangeRecord } from './exchange';
import { placeRunner, type PlaceRecord } from './place';

/** The records of the stages each moved kind leads, by kind: a moved kind with no entry is a type error here. */
type MovedRecordOf = {
  draw: DrawRecord;
  discard: DiscardRecord;
  kill: KillRecord;
  destroy: DestroyRecord;
  stop: StopRecord;
  unstop: UnstopRecord;
  lose: LoseRecord;
  forbid: ForbidRecord;
  score: ScoreRecord;
  return: ReturnRecord;
  removeFromGame: RemoveRecord;
  reveal: RevealRecord;
  examine: ExamineRecord;
  shuffle: ShuffleRecord;
  combat: CombatRecord;
  join: JoinRecord;
  preventEngagement: PreventEngagementRecord;
  flipMission: FlipMissionRecord;
  beginSegment: BeginSegmentRecord;
  flipPile: FlipPileRecord;
  restoreRange: RestoreRangeRecord;
  endAttempt: EndAttemptRecord;
  unrevealedDilemma: UnrevealedDilemmaRecord;
  changeDraw: AttemptChangeRecord;
  changeSpend: AttemptChangeRecord;
  playAsIfInHand: PlayAsIfInHandRecord;
  nameCard: NameCardRecord;
  removeDamage: RemoveDamageRecord;
  chooseValue: ChooseValueRecord;
  take: FromDiscardRecord;
  modify: ModifyRecord;
  download: DownloadRecord;
  chooseOne: OptionRecord;
  searchDilemmaPile: SearchDilemmasRecord;
  takeNamedDilemmas: TakeDilemmasRecord;
  exchange: ExchangeRecord;
  place: PlaceRecord;
};

/** The record of a stage that a moved kind leads, one member for each name. */
export type MovedRecord = MovedRecordOf[keyof MovedRecordOf];

/** The record names that the moved kinds own. */
export type MovedRecordName = MovedRecord['step'];

/** The spec of each moved record name. */
type RecordSpecs = { [N in MovedRecordName]: RecordSpec<Extract<MovedRecord, { step: N }>> };

/** Checks that each record name a kind writes and does not own (#3230) is a moved name, owned by another kind. */
type WrittenNames<T extends { [K in MovedInstruction['kind']]?: MovedRecordName }> = T;

/**
 * The record names a moved kind writes and does not own (#3230), by kind: an exchange and a place (#3231) write `take`'s
 * `fromDiscard`.
 */
type MovedWritesOf = WrittenNames<{ exchange: 'fromDiscard'; place: 'fromDiscard' }>;

type InstructionRunners = {
  [K in MovedInstruction['kind']]: InstructionRunner<
    Extract<MovedInstruction, { kind: K }>,
    MovedRecordOf[K],
    K extends keyof MovedWritesOf ? MovedWritesOf[K] : never
  >;
};

// The runners, one entry for each moved kind: a moved kind with no entry is a type error here.
const runners = (): InstructionRunners => ({
  draw: drawRunner,
  discard: discardRunner,
  kill: killRunner,
  destroy: destroyRunner,
  stop: stopRunner,
  unstop: unstopRunner,
  lose: loseRunner,
  forbid: forbidRunner,
  score: scoreRunner,
  return: returnRunner,
  removeFromGame: removeFromGameRunner,
  reveal: revealRunner,
  examine: examineRunner,
  shuffle: shuffleRunner,
  combat: combatRunner,
  join: joinRunner,
  preventEngagement: preventEngagementRunner,
  flipMission: flipMissionRunner,
  beginSegment: beginSegmentRunner,
  flipPile: flipPileRunner,
  restoreRange: restoreRangeRunner,
  endAttempt: endAttemptRunner,
  unrevealedDilemma: unrevealedDilemmaRunner,
  changeDraw: changeDrawRunner,
  changeSpend: changeSpendRunner,
  playAsIfInHand: playAsIfInHandRunner,
  nameCard: nameCardRunner,
  removeDamage: removeDamageRunner,
  chooseValue: chooseValueRunner,
  take: takeRunner,
  modify: modifyRunner,
  download: downloadRunner,
  chooseOne: chooseOneRunner,
  searchDilemmaPile: searchDilemmaPileRunner,
  takeNamedDilemmas: takeNamedDilemmasRunner,
  exchange: exchangeRunner,
  place: placeRunner,
});

// The record specs, each moved record name owned by exactly one runner: a missing name is a type error here.
const recordSpecs = (): RecordSpecs => ({
  ...drawRunner.records,
  ...discardRunner.records,
  ...killRunner.records,
  ...destroyRunner.records,
  ...stopRunner.records,
  ...unstopRunner.records,
  ...loseRunner.records,
  ...forbidRunner.records,
  ...scoreRunner.records,
  ...returnRunner.records,
  ...removeFromGameRunner.records,
  ...revealRunner.records,
  ...examineRunner.records,
  ...shuffleRunner.records,
  ...combatRunner.records,
  ...joinRunner.records,
  ...preventEngagementRunner.records,
  ...flipMissionRunner.records,
  ...beginSegmentRunner.records,
  ...flipPileRunner.records,
  ...restoreRangeRunner.records,
  ...endAttemptRunner.records,
  ...unrevealedDilemmaRunner.records,
  // `changeDraw` and `changeSpend` share their record (#3227): its spec is taken once, from the module they share.
  ...attemptChangeRecords,
  ...playAsIfInHandRunner.records,
  ...nameCardRunner.records,
  ...removeDamageRunner.records,
  ...chooseValueRunner.records,
  ...takeRunner.records,
  ...modifyRunner.records,
  ...downloadRunner.records,
  ...chooseOneRunner.records,
  ...searchDilemmaPileRunner.records,
  ...takeNamedDilemmasRunner.records,
  ...exchangeRunner.records,
  ...placeRunner.records,
});

/** The game half of a moved instruction's kind. */
export const runnerOf = <I extends MovedInstruction>(i: I): InstructionRunner<I, MovedRecord> =>
  runners()[i.kind as I['kind']] as unknown as InstructionRunner<I, MovedRecord>;

export { isMovedInstruction };
export type { EffectStepAction, InstructionRunner, RecordSpec, RollStage };

/**
 * Whether `name` is a record name of a moved kind. It tests the registry's own keys, so a name of a saved game that the
 * code no longer knows, or a name such as `toString`, is not moved.
 */
export const isMovedRecordName = (name: string): name is MovedRecordName => Object.prototype.hasOwnProperty.call(recordSpecs(), name);

/** Whether the record `s`, not skipped, is of a moved kind. */
export const isMovedRecord = <S extends { step: string }>(s: S): s is Extract<S, MovedRecord> => isMovedRecordName(s.step);

/** Whether the stored record `s` of a moved name is well formed. */
export const movedRecordIsValid = (name: MovedRecordName, s: Record<string, unknown>): boolean => recordSpecs()[name].isValid(s);

/** The log clauses of a moved record. */
export const movedRecordClauses = (s: MovedRecord, event?: string): string[] =>
  (recordSpecs()[s.step] as RecordSpec<MovedRecord>).clauses(s, event);

/**
 * The rolls of the moved instructions of `steps` (`withShuffleOrders`), each on the action the ones before it gave: the
 * action with them, or undefined when none rolls, and whether a roll ended them. A roll whose runner says it ends them
 * (`rollEnds`), such as a draw of dilemmas' or a shuffle of the dilemma pile's order, is the stage's: the rolls after it,
 * and the rest of `withShuffleOrders`, do not run. Any other roll goes on, such as a random discard's `roll` (#3222) or a
 * shuffle of the draw deck's order (#3225). `subject` is what the stage belongs to, which a shuffle's order reads, and
 * `checkRules` the setting a download's warnings read (#3229).
 */
export function movedRolls(
  steps: readonly Instruction[],
  table: TableState,
  action: EffectStepAction,
  subject?: RollStage['subject'],
  checkRules = false,
): { action: EffectStepAction | undefined; ends: boolean } {
  let out: EffectStepAction | undefined;
  for (const step of steps) {
    if (!isMovedInstruction(step)) continue;
    const runner = runnerOf(step);
    const rolled = runner.roll?.(step, table, out ?? action, { steps, subject, checkRules });
    if (!rolled) continue;
    out = rolled;
    if (runner.rollEnds?.(step)) return { action: out, ends: true };
  }
  return { action: out, ends: false };
}

/** The action with the rolls of the moved instructions of `steps` (`movedRolls`), or undefined when none rolls. */
export const movedRollOf = (
  steps: readonly Instruction[],
  table: TableState,
  action: EffectStepAction,
  subject?: RollStage['subject'],
  checkRules = false,
): EffectStepAction | undefined => movedRolls(steps, table, action, subject, checkRules).action;
