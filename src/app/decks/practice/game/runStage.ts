// One stage of an effect (#1863, #2219): `runStage` applies a stage of a play, an order, a trigger, a resolve
// or a mission spend to the table, with the player's input, and returns what the record keeps of it.

import { TableAction, TableState } from '../tableReducer';
import { Instruction, type CostBound } from '../../../../lib/effectSteps';
import { type EffectRecordStepName, type EffectStepRecord } from './record/entries';
import { isMovedInstruction, runnerOf } from './instructions';
import type { StageRun } from './instructions/stage';
import { downloadOntoDrawDeck } from './download';
import type { EffectStepInput, GameState } from './state';
import { type StageSubject, costRecordBound } from './pending';
import { unhandledKind } from '../../../../lib/unhandledKind';

/** The name a record gives the stage led by `step` (#1863). */
export const recordStepName = (step: Instruction): EffectRecordStepName =>
  isMovedInstruction(step)
    ? runnerOf(step).recordName(step)
    : // Every kind is named above (#3166); a kind the code no longer knows, from a saved game, keeps its own name.
      (unhandledKind(step) ?? (step as { kind: EffectRecordStepName }).kind);

// Applies the instructions of a stage in order (#1863), checked against the table as each per-kind reducer before it
// checked them: null when the input does not fit the stage, so a stale dispatch changes nothing. The first instruction
// reads the input; the automatic instructions after it read only what came before. A download played aboard the played
// ship (#1811) gives its charged move as `played`, which joins the play's entry.
export function runStage(
  state: GameState,
  subject: StageSubject,
  input: EffectStepInput,
): { table: TableState; record: EffectStepRecord; played?: Extract<TableAction, { type: 'move' }> } | null {
  const start = state.table;
  const completedMissions = start.missions.filter((s) => s.completed === true).length;
  const anyCompleted = completedMissions > 0;
  // The trigger's entry, which a selector reads (#2315, `game/select.ts`): none for another subject.
  const triggerEntry = subject.kind === 'trigger' ? state.log[subject.pending.entry] : undefined;
  // Seven of Nine Part of the Greater Whole (#3052): a count the order's cost recorded.
  const orderUsed = subject.kind === 'order' ? state.log[subject.pending.entry] : undefined;
  // The state the instructions pass on (#3217, `instructions/stage.ts`): each reads what the ones before it left.
  let run: StageRun = {
    table: start,
    record: null,
    downloaded: [],
    revealedThisWay: [],
    discarded: 0,
    removedCount: 0,
    setAside: [],
    tail: {},
    start,
    state,
    subject,
    lead: true,
    anyCompleted,
    triggerEntry,
    // Read only by the instructions that need them, such as a draw, as a test's subject may leave them out.
    get at() {
      return subject.kind === 'play' ? subject.pending.at : undefined;
    },
    get sourceId() {
      return subject.kind === 'trigger' ? subject.pending.target.source : undefined;
    },
    costBound: (bound: CostBound) => (orderUsed?.kind === 'orderUsed' ? costRecordBound(orderUsed.cost, bound) : 0),
  };
  for (const [i, step] of subject.stage.steps.entries()) {
    const lead = i === 0;
    run.lead = lead;
    // A moved kind (#3217) runs from its game half (`game/instructions/`).
    if (isMovedInstruction(step)) {
      const next = runnerOf(step).run(step, input, run);
      if (!next) return null;
      run = next;
      continue;
    }
    // Every instruction below leads its stage.
    if (!lead) return null;
    // Every kind is narrowed away by now (#3166): a new kind with no block above fails the type check here. At run time
    // a kind the code no longer knows, from a saved game, falls off the loop as before.
    unhandledKind(step);
  }
  if (run.toTop) {
    const topped = downloadOntoDrawDeck(run.table, run.toTop);
    if (!topped) return null;
    run.table = topped;
  }
  if (!run.record) return null;
  // A download writes its own `shuffled: false` when its stage does not shuffle (`game/instructions/download.ts`), and is read
  // as shuffled otherwise, so the tail adds none to it.
  const shuffledTail = run.record.step === 'download' ? {} : run.tail.shuffled ? { shuffled: true } : {};
  return {
    table: run.table,
    record: {
      ...run.record,
      ...(run.tail.drew !== undefined ? { drew: run.tail.drew } : {}),
      ...(run.tail.drewDilemmas !== undefined ? { drewDilemmas: run.tail.drewDilemmas } : {}),
      ...(run.tail.discardedTop !== undefined ? { discardedTop: run.tail.discardedTop } : {}),
      ...(run.tail.discardedTopCards !== undefined ? { discardedTopCards: run.tail.discardedTopCards } : {}),
      ...(run.tail.discardedAtRandom !== undefined ? { discardedAtRandom: run.tail.discardedAtRandom } : {}),
      ...(run.tail.drawChange !== undefined ? { drawChange: run.tail.drawChange } : {}),
      ...(run.tail.spendChange !== undefined ? { spendChange: run.tail.spendChange } : {}),
      ...(run.tail.dilemmaPileShuffled ? { dilemmaPileShuffled: true as const } : {}),
      ...(run.tail.placedOnThis ? { placedOnThis: run.tail.placedOnThis } : {}),
      ...(run.tail.placedAtHeadquarters ? { placedAtHeadquarters: run.tail.placedAtHeadquarters } : {}),
      ...(run.tail.placedBeneath ? { placedBeneath: run.tail.placedBeneath } : {}),
      ...(run.tail.scored !== undefined ? { scored: run.tail.scored } : {}),
      ...(run.tail.modified ? { modified: run.tail.modified } : {}),
      ...(run.tail.restoredRange ? { restoredRange: run.tail.restoredRange } : {}),
      ...(run.tail.flippedMission ? { flippedMission: run.tail.flippedMission } : {}),
      ...shuffledTail,
    },
    ...(run.played ? { played: run.played } : {}),
  };
}
