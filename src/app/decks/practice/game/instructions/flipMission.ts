// The game half of the instruction kind `flipMission` (#3227, #3167): its run and its record with its check and log text.
// Its data half is `src/lib/instructions/flipMission.ts`.
//
// A lead writes the record `flipMission`; one after the lead, such as Genesis Planet's after its place (#2857), writes the
// tail's `flippedMission`.

import type { FlipMissionInstruction } from '../../../../../lib/effectSteps';
import { tableReducer } from '../../tableReducer';
import { missionName } from '../record/entryFor';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, StageRun } from './stage';

/** The mission a `flipMission` instruction turned over (#2189), and whether it shows its back now. */
export type FlipMissionRecord = { step: 'flipMission'; mission: string; flipped: boolean };

function runFlipMission(_step: FlipMissionInstruction, _input: EffectStepInput, stage: StageRun): StageRun | null {
  // Meridian, Neutral Sector (#2189): the trigger's source is the mission card of its slot, turned over by the same
  // table change as the table's flip of a mission, so the stage is one entry and one undo.
  // An order of the mission card (#2857, Genesis Planet) flips it the same way, after the place that leads its stage.
  const { subject } = stage;
  const id = subject.kind === 'trigger' ? subject.pending.target.source : subject.kind === 'order' ? subject.pending.id : undefined;
  const slot = id === undefined ? -1 : stage.table.missions.findIndex((m) => m.mission?.id === id);
  if (id === undefined || slot < 0) return null;
  const table = tableReducer(stage.table, { type: 'flipMission', id });
  const flip = { mission: missionName(table, slot), flipped: !!table.missions[slot].mission?.flipped };
  if (stage.lead) return { ...stage, table, record: { step: 'flipMission', ...flip } };
  return { ...stage, table, tail: { ...stage.tail, flippedMission: flip } };
}

/** The game half of `flipMission`. */
export const flipMissionRunner: InstructionRunner<FlipMissionInstruction, FlipMissionRecord> = {
  recordName: () => 'flipMission',
  leadsWithoutInput: () => true,
  run: runFlipMission,
  // No panel: it runs with no input (`isAutomaticInstruction`, `leadsWithoutInput`).
  prompt: () => undefined,
  records: {
    flipMission: {
      isValid: (s) => typeof s.mission === 'string' && s.mission !== '' && typeof s.flipped === 'boolean',
      clauses: (s) => [`flipped ${s.mission} to its ${s.flipped ? 'back' : 'front'}`],
    },
  },
};
