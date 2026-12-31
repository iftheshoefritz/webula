// The game half of the instruction kind `lose` (#3224, #3167): its run, its prompt, and its record with its check and log
// text. Its data half is `src/lib/instructions/lose.ts`.
//
// The verb lose for a time (#2483) and on a requirement (#2672), on the set primitive of a characteristic, `setUntil`
// (`../stop.ts`).

import type { LoseCharacteristicInstruction, LoseInstruction } from '../../../../../lib/effectSteps';
import type { TimedChange } from '../../../../../lib/modifiers/model';
import { cardDisplayName } from '../../../../../lib/cardCount';
import type { ResolveStep } from '../../ResolvingPanel';
import { requirementSubtractOptionsOf } from '../../attempt';
import { findInstanceAnywhere, type TableState } from '../../tableReducer';
import { cardsText } from '../../logWords';
import { isNames, type RecordEntry } from '../record/entries';
import { cardName } from '../record/entryFor';
import { selectedCardsOf } from '../select';
import { setUntil } from '../stop';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The records of a lose: the personnel a `lose` instruction marked (#2483, Deal With the Count Man), none: empty; or the
 * skill a `lose` instruction subtracted from the requirements of the attempted mission, by name (#2672).
 */
export type LoseRecord = { step: 'lose'; cards: string[] } | { step: 'lose'; subtract: string; mission: string };

/**
 * The verb lose for a time (#2483, `LoseInstruction`): each personnel of the selector still on the table cannot use its
 * abilities, attributes and skills until the end of the turn, a `TimedChange` with `cannotUse` on `turnTimed`
 * (`setUntil`), which the next turn clears and which outlasts the source card. None selected marks no one.
 */
export function runLose(
  table: TableState,
  used: RecordEntry | undefined,
  step: LoseCharacteristicInstruction,
  source: { id: string; title: string },
): { table: TableState; record: LoseRecord } {
  const ids = selectedCardsOf(step.target, used, table, source.id).filter(
    (id) => findInstanceAnywhere(table, id)?.instance.card?.type === 'personnel',
  );
  let next = table;
  for (const id of ids)
    next = setUntil(next, { title: source.title, sourceId: source.id, targetId: id, changes: {}, cannotUse: true }, true);
  return { table: next, record: { step: 'lose', cards: ids.map((id) => cardName(table, id)) } };
}

/**
 * The verb lose on a requirement (#2672, `LoseRequirementSkillInstruction`): one level of the skill `skill`, the player's pick
 * among `requirementSubtractOptionsOf`, lost from the requirements of the attempted mission, a `TimedChange` with a
 * `subtract` `requirement` keyed to the mission card on the attempt (`setUntil`), which ends with the attempt. Null for
 * a pick that is not one of them, or with no attempt, which changes nothing.
 */
export function runSubtractRequirement(
  table: TableState,
  source: { id: string; title: string },
  skill: unknown,
): { table: TableState; record: LoseRecord } | null {
  const slot = table.attempt ? table.missions[table.attempt.missionIndex] : undefined;
  const mission = slot?.mission;
  if (!mission || typeof skill !== 'string' || !requirementSubtractOptionsOf(table).includes(skill)) return null;
  const change: TimedChange = {
    title: source.title,
    sourceId: source.id,
    targetId: mission.id,
    changes: {},
    requirement: { subtract: skill },
  };
  return { table: setUntil(table, change), record: { step: 'lose', subtract: skill, mission: cardName(table, mission.id) } };
}

/** The stage's run of a lose, which leads its stage. */
function runLoseStage(step: LoseInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!stage.lead) return null;
  const { subject } = stage;
  if (step.of === 'requirementSkill') {
    // The verb lose on the attempted mission's requirements (#2672): Outlining the Stakes's pick.
    if (subject.kind !== 'trigger' && subject.kind !== 'resolving') return null;
    const id = subject.kind === 'trigger' ? subject.pending.target.source : subject.event.id;
    const ran = runSubtractRequirement(stage.table, { id, title: cardName(stage.table, id) }, input.skill);
    if (!ran) return null;
    return { ...stage, table: ran.table, record: ran.record };
  }
  // The verb lose for a time (#2483): Deal With the Count Man's named personnel, from its source.
  if (subject.kind !== 'trigger') return null;
  const id = subject.pending.target.source;
  const ran = runLose(stage.table, stage.triggerEntry, step, { id, title: cardName(stage.table, id) });
  return { ...stage, table: ran.table, record: ran.record };
}

/** The prompt of a stage that a lose leads. */
function losePrompt(step: LoseInstruction, { table, send }: PromptContext): ResolveStep | undefined {
  // "subtract a skill from those requirements" (#2672, Outlining the Stakes): a skill the attempted mission's
  // requirements name now. The lose of a characteristic (#2483) runs with no input.
  if (step.of !== 'requirementSkill') return undefined;
  const slot = table.attempt ? table.missions[table.attempt.missionIndex] : undefined;
  const mission = slot?.mission ? cardDisplayName(slot.mission.card) : 'the mission';
  return {
    step: 'chooseSkill',
    prompt: `Subtract a skill from the requirements of ${mission}`,
    skills: requirementSubtractOptionsOf(table),
    onChoose: (skill) => send({ skill }),
  };
}

/** The game half of `lose`. */
export const loseRunner: InstructionRunner<LoseInstruction, LoseRecord> = {
  recordName: () => 'lose',
  // The named personnel marked (#2483, Deal With the Count Man).
  leadsWithoutInput: (step) => step.of !== 'requirementSkill',
  run: runLoseStage,
  prompt: losePrompt,
  records: {
    lose: {
      isValid: (s) =>
        'subtract' in s ? typeof s.subtract === 'string' && s.subtract !== '' && typeof s.mission === 'string' : isNames(s.cards),
      clauses: (s) => {
        if ('subtract' in s) return [`subtracted ${s.subtract} from the requirements of ${s.mission}`];
        return [
          s.cards.length
            ? `${cardsText(s.cards)} cannot use abilities, attributes and skills until the end of the turn`
            : 'named no personnel in play',
        ];
      },
    },
  },
};
