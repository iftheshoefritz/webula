// The game half of the instruction kind `nameCard` (#3228, #3167): its run, its prompt, and its record with the
// record's check and log text. Its data half is `src/lib/instructions/nameCard.ts`.
//
// A recorded name (#2024): the title is kept on the card the ability belongs to (`CardInstance.named`). The prompt reads
// the titles it offers from `nameCardOptionsOf` of `PromptContext`.

import type { NameCardInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { tableReducer } from '../../tableReducer';
import { nameCardTitles } from '../../orders';
import { dilemmasBeneathMissionsTitles, nameableRegions } from '../../dilemmaTitles';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/** A recorded name (#2024, Data From the City of Rateg): the card title named, kept on the order's card. */
export type NameCardRecord = { step: 'name'; named: string };

function runNameCardStage(step: NameCardInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  const { subject } = stage;
  // Data From the City of Rateg, Roger Korby (#2024): a card title, kept on the order's card, or on the played card
  // of a "when you play" effect (#1789). A dilemma, or a dilemma or an event, may be any title, as the named dilemma of a
  // `nameDilemma` cost choice; a commanded personnel must be one of `nameCardTitles`. A trigger's name is kept on its
  // source card, Sendrii System's on the mission card (#2150).
  if ((subject.kind !== 'order' && subject.kind !== 'play' && subject.kind !== 'trigger') || typeof input.name !== 'string') return null;
  const named = input.name.trim();
  if (!named) return null;
  const holder = subject.kind === 'trigger' ? subject.pending.target.source : subject.pending.id;
  if (step.of.kind === 'commandedPersonnel' && !nameCardTitles(stage.table, step.of, holder).includes(named)) return null;
  // A dilemma beneath one of the player's missions (#2920) must be one of them.
  if (step.of.kind === 'beneathYourMissions' && !dilemmasBeneathMissionsTitles(stage.table).includes(named)) return null;
  // A region (#2954) must be one of the card data's.
  if (step.of.kind === 'region' && !nameableRegions().includes(named)) return null;
  // A name that lasts the turn (#2920) keeps the turn it was named in, as a `nameDilemma` cost choice's (#2141); one
  // that lasts while the card is in play (#2954) is marked so.
  const table = tableReducer(stage.table, {
    type: 'setNamed',
    id: holder,
    named,
    ...(step.until === 'turn' ? { namedTurn: stage.table.turn } : step.until === 'inPlay' ? { namedInPlay: true as const } : {}),
  });
  return { ...stage, table, record: { step: 'name', named } };
}

function nameCardPrompt(step: NameCardInstruction, { send, sourceId, pendingTrigger, nameCardOptionsOf }: PromptContext): ResolveStep {
  // Data From the City of Rateg, Roger Korby (#2024): a dilemma title, or a personnel the player commands; the
  // play of an event on a mission card (#1789): a dilemma or an event.
  return {
    step: 'nameCard',
    ...nameCardOptionsOf(step.of, sourceId ?? pendingTrigger?.target.source),
    onName: (name) => send({ name }),
  };
}

/** The game half of `nameCard`. */
export const nameCardRunner: InstructionRunner<NameCardInstruction, NameCardRecord> = {
  recordName: () => 'name',
  // It waits for the player's name.
  leadsWithoutInput: () => false,
  run: runNameCardStage,
  prompt: nameCardPrompt,
  records: {
    name: {
      isValid: (s) => typeof s.named === 'string' && s.named !== '',
      clauses: (s) => [`named ${s.named}`],
    },
  },
};
