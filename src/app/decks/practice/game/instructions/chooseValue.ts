// The game half of the instruction kind `chooseValue` (#3228, #3167): its run, its prompt, and its records with their
// checks and log text. Its data half is `src/lib/instructions/chooseValue.ts`.
//
// The shared "choose a value" (#2330): the value the player picks is kept on a card, where a later instruction or rule
// reads it. A skill's record is `choose`, an affiliation's `affiliation`: the names of the instructions it replaced, so a
// save from before loads.

import type { ChooseValueInstruction, ChooseValueOf } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { findInstanceAnywhere, tableReducer } from '../../tableReducer';
import { chooseAffiliationOptions, chooseSkillCardOf, chooseSkillOptions } from '../../orders';
import { affiliationLabel } from '../../keptAffiliation';
import { cardName } from '../record/entryFor';
import { downloadedShipOf } from '../download';
import { recordsSoFar } from '../pending';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * A recorded choice (#1837, Renewal Scroll): the skill chosen, kept on the order's card; `forOpponent` (#2698, A Royal
 * Welcome) says the player named it for the opponent on the solo table.
 */
export type ChooseRecord = { step: 'choose'; skill: string; forOpponent?: true };

/**
 * A kept change of affiliation (#2025, Mitena Haro): the order's card and the affiliation it became, lowercased;
 * with no `affiliation`, no affiliation qualified and the card is its printed affiliation again.
 */
export type AffiliationRecord = { step: 'affiliation'; card: string; affiliation?: string };

/** The records of a `chooseValue` that leads its stage. */
export type ChooseValueRecord = ChooseRecord | AffiliationRecord;

// The name a record of a `chooseValue` keeps (#2330): the names of the instructions it replaced, so a save from before loads.
const chooseValueRecordName = (of: ChooseValueOf): ChooseValueRecord['step'] => (of.kind === 'skill' ? 'choose' : 'affiliation');

function runChooseValueStage(step: ChooseValueInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  const { subject, start } = stage;
  if (step.of.kind === 'skill') {
    // Renewal Scroll (#1837): one skill of the card the order's cost placed on its card, kept on that card; A Royal
    // Welcome (#2698): any skill less its exclusions, named for the opponent.
    // Benjamin Finney Bitter Records Officer (#3090): a play's, kept on the played card.
    if ((subject.kind !== 'order' && subject.kind !== 'play') || typeof input.skill !== 'string') return null;
    if (!chooseSkillOptions(stage.table, subject.pending.id, step.of).includes(input.skill)) return null;
    // Benjamin Sisko Outlaw (#3054): a pick that lasts while the card stays in play.
    const table = tableReducer(stage.table, {
      type: 'setNamed',
      id: subject.pending.id,
      named: input.skill,
      ...(step.of.inPlay ? { namedInPlay: true as const } : {}),
    });
    return {
      ...stage,
      table,
      record: { step: 'choose', skill: input.skill, ...(step.of.forOpponent ? { forOpponent: true as const } : {}) },
    };
  }
  if (step.of.kind === 'affiliation' && step.of.anyOn) {
    // Sector 21396 Commandeer Prototype (#2823): any affiliation, kept on the ship the download before it placed, which
    // the download's stage always places.
    const ship = downloadedShipOf(stage.table, recordsSoFar(start, subject));
    if (!ship || typeof input.affiliation !== 'string' || !chooseAffiliationOptions(stage.table, step.of).includes(input.affiliation))
      return null;
    const table = tableReducer(stage.table, { type: 'setKeptAffiliation', id: ship.id, affiliation: input.affiliation });
    return { ...stage, table, record: { step: 'affiliation', card: cardName(start, ship.id), affiliation: input.affiliation } };
  }
  if (step.of.kind === 'affiliation') {
    // Mitena Haro Planted Observer (#2025): an affiliation of `chooseAffiliationOptions`, kept on the order's card. With
    // none to pick the instruction takes no pick, and executing the order again ends the earlier effect.
    if (subject.kind !== 'order') return null;
    const options = chooseAffiliationOptions(stage.table, step.of);
    if (
      options.length === 0 ? input.affiliation !== undefined : typeof input.affiliation !== 'string' || !options.includes(input.affiliation)
    ) {
      return null;
    }
    const table = tableReducer(stage.table, {
      type: 'setKeptAffiliation',
      id: subject.pending.id,
      ...(input.affiliation ? { affiliation: input.affiliation } : {}),
    });
    return {
      ...stage,
      table,
      record: {
        step: 'affiliation',
        card: cardName(start, subject.pending.id),
        ...(input.affiliation ? { affiliation: input.affiliation } : {}),
      },
    };
  }
  // An `of` that none of the blocks above handles changes nothing, as before.
  return stage;
}

function chooseValuePrompt(
  step: ChooseValueInstruction,
  { table, send, sourceId, played, pendingOrder, pendingTrigger }: PromptContext,
): ResolveStep | undefined {
  // Sector 21396 Commandeer Prototype (#2823): any affiliation, for the ship the download before it placed. A trigger's
  // stage has no `sourceId`.
  if (step.of.kind === 'affiliation' && step.of.anyOn) {
    const ship = downloadedShipOf(table, pendingOrder?.steps ?? pendingTrigger?.steps ?? played?.steps ?? []);
    if (!ship) return undefined;
    return {
      step: 'chooseAffiliation',
      affiliations: chooseAffiliationOptions(table, step.of),
      prompt: `Name an affiliation: ${cardName(table, ship.id)} becomes that affiliation`,
      ...(ship.keptAffiliation ? { current: ship.keptAffiliation } : {}),
      onChoose: (affiliation) => send(affiliation ? { affiliation } : {}),
    };
  }
  if (step.of.kind === 'skill') {
    // Benjamin Finney Bitter Records Officer (#3090): a play's, kept on the played card.
    const holder = sourceId ?? played?.id;
    if (!holder) return undefined;
    // Renewal Scroll (#1837): a skill of the card the order placed on its card.
    // Benjamin Sisko Outlaw (#3054): the card's own choice, each chip in its words; no placed card.
    if (step.of.among)
      return {
        step: 'chooseSkill',
        prompt: 'Choose one for this personnel to gain',
        skills: chooseSkillOptions(table, holder, step.of),
        labels: step.of.among.map((o) => o.text),
        onChoose: (skill) => send({ skill }),
      };
    const card = chooseSkillCardOf(table, holder);
    return {
      step: 'chooseSkill',
      ...(card ? { card } : {}),
      // A Royal Welcome (#2698): any skill, named for the opponent.
      ...(step.of.anySkill ? { prompt: step.of.forOpponent ? 'Name a skill for your opponent' : 'Name a skill' } : {}),
      skills: chooseSkillOptions(table, holder, step.of),
      onChoose: (skill) => send({ skill }),
    };
  }
  if (!sourceId) return undefined;
  // A skill the target has (#2331), or another personnel's (#2401), or a species it becomes (#2945), is the value of
  // an attempt ability's gain: an effect has no target.
  if (step.of.kind === 'skillItHas' || step.of.kind === 'skillOfPersonnel' || step.of.kind === 'species') return undefined;
  // Mitena Haro Planted Observer (#2025): the affiliations of which the player commands three personnel.
  const current = findInstanceAnywhere(table, sourceId)?.instance.keptAffiliation;
  return {
    step: 'chooseAffiliation',
    affiliations: chooseAffiliationOptions(table, step.of),
    ...(current ? { current } : {}),
    onChoose: (affiliation) => send(affiliation ? { affiliation } : {}),
  };
}

/** The game half of `chooseValue`. */
export const chooseValueRunner: InstructionRunner<ChooseValueInstruction, ChooseValueRecord> = {
  recordName: (step) => chooseValueRecordName(step.of),
  // It waits for the player's choice.
  leadsWithoutInput: () => false,
  run: runChooseValueStage,
  prompt: chooseValuePrompt,
  records: {
    choose: {
      isValid: (s) => typeof s.skill === 'string' && s.skill !== '',
      // A Royal Welcome (#2698): "named Medical for the opponent".
      clauses: (s) => [s.forOpponent === true ? `named ${s.skill} for the opponent` : `chose ${s.skill}`],
    },
    affiliation: {
      isValid: (s) =>
        typeof s.card === 'string' &&
        s.card !== '' &&
        (s.affiliation === undefined || (typeof s.affiliation === 'string' && s.affiliation !== '')),
      // "Mitena Haro Planted Observer became Bajoran", or, with none to pick, her printed affiliation again.
      clauses: (s) => [s.affiliation ? `${s.card} became ${affiliationLabel(s.affiliation)}` : `${s.card} became no other affiliation`],
    },
  },
};
