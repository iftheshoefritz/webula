// The game half of the instruction kind `chooseOne` (#3239, #3167): its run, its prompt, and its record with the
// record's check and log text. Its data half is `src/lib/instructions/chooseOne.ts`.
//
// "choose one: …" (#2018, Two of Nine Transtator Drone): the choice changes no card; the option's instructions are the
// stages after it (`stagesOf` with the choices of the record). An option with a cost (#2567) is paid when chosen. The
// prompt reads `optionPick` and `setOptionPick` of `PromptContext`, the option chosen and not yet paid.

import type { ChooseOneInstruction } from '../../../../../lib/effectSteps';
import { costPickCount, costStepWords, stepNeedsPick } from '../../../../../lib/costSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { chooseOnePayable, costCandidates } from '../../orders';
import { tableViewOf } from '../../tableView';
import { beginGroupsOf } from '../combat';
import { costStepsPaid } from '../costs';
import { isIndex, isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';
import { cardsText } from '../../logWords';

// The option a `chooseOne` instruction picked (#2018, Two of Nine Transtator Drone): its place among the instruction's options,
// which sets the stages after it, and its words, for the log.
// `stopped` (#2567): the personnel the option's cost stopped, Tampering With Time's [Fut] or [Pa] personnel.
export type OptionRecord = {
  step: 'option';
  option: number;
  text: string;
  stopped?: string[];
  revealed?: string[];
  killed?: string[];
  removed?: string[];
};

function runChooseOneStage(step: ChooseOneInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  const { subject } = stage;
  // Two of Nine Transtator Drone (#2018), an event's resolve (#2530, Tacking Into the Wind): the choice changes no
  // card; the option's instructions are the stages after it.
  // A trigger's (#2567): an option with a cost is paid when chosen, the pick in `input.ids`, all or nothing.
  // A play's (#2849, The Doctor Emergency Command Hologram): its options have no cost.
  if (subject.kind === 'spend' || subject.kind === 'state' || !isIndex(input.option)) return null;
  const option = step.options[input.option];
  if (!option) return null;
  // An option that begins combat (#2652, All-Out War) only while a group may begin it.
  if (option.steps.some((s) => s.kind === 'combat' && beginGroupsOf(stage.table, s).length === 0)) return null;
  // An option with a condition (#3072, Waken Superior Sleeper) only while it holds.
  if (option.condition && !option.condition.holds(tableViewOf(stage.table))) return null;
  let table = stage.table;
  let paidNames: Partial<Record<'stopped' | 'revealed' | 'killed' | 'removed', string[]>> = {};
  if (option.cost?.length) {
    const sourceId =
      subject.kind === 'trigger'
        ? subject.pending.target.source
        : subject.kind === 'order' || subject.kind === 'play'
          ? subject.pending.id
          : subject.event.id;
    const paid = costStepsPaid(table, option.cost, sourceId, cardName(table, sourceId), () => undefined, {
      ...(input.ids !== undefined ? { ids: input.ids } : {}),
    });
    if (!paid) return null;
    table = paid.table;
    // The cards each step took, by its verb (#2865): Alice 471's reveal of the hand or kill of herself,
    // or Sha Ka Ree's removal of a ship from the game (#2822).
    for (const p of paid.paid) {
      const key =
        p.step.kind === 'reveal' ? 'revealed' : p.step.kind === 'kill' ? 'killed' : p.step.kind === 'remove' ? 'removed' : 'stopped';
      paidNames = { ...paidNames, [key]: [...(paidNames[key] ?? []), ...p.names] };
    }
  }
  return { ...stage, table, record: { step: 'option', option: input.option, text: option.text, ...paidNames } };
}

function chooseOnePrompt(
  step: ChooseOneInstruction,
  { table, send, sourceId, pendingTrigger, optionPick, setOptionPick }: PromptContext,
): ResolveStep {
  // An option with a cost (#2567): the options the player can pay as chips, the first chosen at first, and the
  // pick of the chosen one's stop, or (#2865) of its reveal; the button pays it and chooses the option. A cost with
  // no pick, Alice 471's kill of herself, is a confirm.
  const costSource = sourceId ?? pendingTrigger?.target.source ?? '';
  const costStep = (i: number | undefined) => (i === undefined ? undefined : step.options[i]?.cost?.[0]);
  if (step.options.some((o) => o.cost?.length)) {
    const payable = step.options.flatMap((o, i) => (chooseOnePayable(table, o, costSource) ? [i] : []));
    const chosen = optionPick !== undefined && payable.includes(optionPick) ? optionPick : payable[0];
    const cost = costStep(chosen);
    const pick = cost && stepNeedsPick(cost) ? cost : undefined;
    const words = pick ? costStepWords(pick) : undefined;
    return {
      step: 'orderCost',
      task: words ? `Choose one, and ${words.task.charAt(0).toLowerCase()}${words.task.slice(1)}` : 'Choose one',
      action: words ? words.action : 'Choose',
      count: pick ? costPickCount(pick) : 0,
      cards: pick ? costCandidates(table, pick, costSource) : [],
      ...(pick ? {} : { noPick: true as const }),
      options: payable.map((i) => ({ text: step.options[i].text, chosen: i === chosen, onChoose: () => setOptionPick(i) })),
      onPay: (ids) => {
        if (chosen === undefined) return;
        setOptionPick(undefined);
        send({ option: chosen, ...(pick ? { ids } : {}) });
      },
    };
  }
  // Two of Nine Transtator Drone (#2018): the options as buttons; the pick opens the option's first stage. An option
  // whose combat no group may begin (#2652, All-Out War's engagement with no staffed [Kli] ship) is not offered.
  const offered = step.options.flatMap((o, i) => (chooseOnePayable(table, o, costSource) ? [i] : []));
  return {
    step: 'chooseOne',
    options: offered.map((i) => step.options[i].text),
    onChoose: (option) => send({ option: offered[option] }),
  };
}

/** The game half of `chooseOne`. */
export const chooseOneRunner: InstructionRunner<ChooseOneInstruction, OptionRecord> = {
  recordName: () => 'option',
  // It waits for the player's choice.
  leadsWithoutInput: () => false,
  run: runChooseOneStage,
  prompt: chooseOnePrompt,
  records: {
    option: {
      isValid: (s) =>
        isIndex(s.option) &&
        typeof s.text === 'string' &&
        s.text !== '' &&
        [s.stopped, s.revealed, s.killed, s.removed].every((names) => names === undefined || isNames(names)),
      clauses: (s) => [
        `chose to ${s.text}`,
        ...(s.stopped?.length ? [`stopped ${cardsText(s.stopped)}`] : []),
        ...(s.revealed?.length ? [`revealed ${cardsText(s.revealed)} from the hand`] : []),
        ...(s.killed?.length ? [`killed ${cardsText(s.killed)}`] : []),
        ...(s.removed?.length ? [`removed ${cardsText(s.removed)} from the game`] : []),
      ],
    },
  },
};
