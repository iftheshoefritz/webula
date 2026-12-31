// The game half of the instruction kind `forbid` (#3224, #3167): its run, its prompt, and its record with its check and
// log text. Its data half is `src/lib/instructions/forbid.ts`.
//
// The verbs stop, attempt, random selection and begin combat, forbidden for a time (#2685, #2671, #2950, #3070), on the
// set primitive of a characteristic, `setUntil` (`../stop.ts`).

import { downloadTakes, type ForbidInstruction, type PickedPersonnelOf } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { personnelCandidateGroups, presentPersonnelGroups } from '../../personnelChoice';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../tableReducer';
import { cardsText } from '../../logWords';
import { isNames, type RecordEntry } from '../record/entries';
import { cardName } from '../record/entryFor';
import { selectedCardsOf } from '../select';
import { setUntil } from '../stop';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The records of a forbid: the personnel a `forbid` instruction marked (#2685, Leap of Faith), none: empty.
 * `randomSelection` (#2950, Fennim Incisive Physician): excluded from random selections until the end of the attempt.
 * `byAnything` (#3090, Jeffrey Pierce): cannot be stopped by anything, not by dilemmas alone. `beginCombat` (#3070,
 * Maleth): of the player, who can begin no combat and no engagement, so it names no card. Or the mission a `forbid`
 * instruction of the verb attempt marked (#2671, Indomitable), by name.
 */
export type ForbidRecord =
  | { step: 'forbid'; cards: string[]; kill?: true; randomSelection?: true; beginCombat?: true; byAnything?: true }
  | { step: 'forbid'; mission: string };

/** The personnel a `forbid` of the player's pick may take (#3090, `PickedPersonnelOf`), `sourceId` the effect's card. */
export const pickedPersonnelCandidates = (table: TableState, of: PickedPersonnelOf, sourceId: string | undefined): CardInstance[] =>
  (of.present ? presentPersonnelGroups(table, sourceId) : personnelCandidateGroups(table))
    .flatMap((g) => g.cards.map((c) => c.card))
    .filter((c) => downloadTakes({ test: of.test }, c.card));

/**
 * The verb stop, forbidden for a time (#2685, `ForbidInstruction`): each personnel of the selector still on the table cannot be
 * stopped by dilemmas until the end of the turn, a `TimedChange` with `cannotBeStoppedByDilemmas` on `turnTimed`
 * (`setUntil`), which the next turn clears. The dilemma bot's Resolve reads it when it plays the dilemma, so a stop of
 * him by the dilemma already revealed is ignored too. None selected marks no one. The verb attempt (#2671) marks the
 * mission card of the event's slot instead. A `pickedPersonnel` (#3090) is the player's `picked`, one candidate, none
 * with no candidate; null for any other pick.
 */
export function runForbid(
  table: TableState,
  used: RecordEntry | undefined,
  step: ForbidInstruction,
  source: { id: string; title: string },
  picked?: unknown,
): { table: TableState; record: ForbidRecord } | null {
  if (step.verb === 'beginCombat') {
    // The verb begin combat (#3070, `ForbidCombatInstruction`): of the player, so it is keyed to the source card itself.
    const change = { title: source.title, sourceId: source.id, targetId: source.id, changes: {}, cannotBeginCombat: true as const };
    return { table: setUntil(table, change, true), record: { step: 'forbid', cards: [], beginCombat: true } };
  }
  if (step.verb === 'attempt') {
    // The verb attempt (#2671, `ForbidAttemptInstruction`): the mission card of the event's slot, which the use recorded.
    const index = used?.kind === 'triggerUsed' ? used.eventMission : undefined;
    const mission = index !== undefined ? table.missions[index]?.mission : undefined;
    if (!mission) return { table, record: { step: 'forbid', cards: [] } };
    const change = { title: source.title, sourceId: source.id, targetId: mission.id, changes: {}, cannotBeAttempted: true as const };
    return { table: setUntil(table, change, true), record: { step: 'forbid', mission: cardName(table, mission.id) } };
  }
  let ids: string[];
  if (step.of.kind === 'pickedPersonnel') {
    const candidates = pickedPersonnelCandidates(table, step.of, source.id).map((c) => c.id);
    ids = Array.isArray(picked) ? picked : [];
    if (ids.length !== Math.min(1, candidates.length) || !ids.every((id) => candidates.includes(id))) return null;
  } else
    ids = selectedCardsOf(step.of, used, table, source.id).filter(
      (id) => findInstanceAnywhere(table, id)?.instance.card?.type === 'personnel',
    );
  let next = table;
  if (step.verb === 'randomSelection') {
    // Fennim Incisive Physician (#2950, `ForbidRandomSelectionInstruction`): out of every random selection to the end of the
    // attempt, keyed to the personnel itself, not to a dilemma.
    for (const id of ids)
      next = setUntil(next, {
        title: source.title,
        sourceId: source.id,
        targetId: id,
        changes: {},
        selection: 'excludeChosen',
        excluded: id,
      });
    return { table: next, record: { step: 'forbid', cards: ids.map((id) => cardName(table, id)), randomSelection: true } };
  }
  // George Primmin Starfleet Security (#2869): "cannot be killed or stopped by dilemmas", with `kill`.
  const kill = step.kill ? { cannotBeKilledByDilemmas: true as const } : {};
  // Jeffrey Pierce On The Edge (#3090): "cannot be stopped", by a dilemma or by anything else.
  const anything = step.by === 'anything' ? { cannotBeStopped: true as const } : {};
  for (const id of ids)
    next = setUntil(
      next,
      { title: source.title, sourceId: source.id, targetId: id, changes: {}, cannotBeStoppedByDilemmas: true, ...kill, ...anything },
      true,
    );
  return {
    table: next,
    record: {
      step: 'forbid',
      cards: ids.map((id) => cardName(table, id)),
      ...(step.kill ? { kill: true } : {}),
      ...(step.by === 'anything' ? { byAnything: true } : {}),
    },
  };
}

/**
 * The stage's run of a forbid (#2685), which leads its stage: Leap of Faith's personnel the use named. Janice Rand Captain's Yeoman, Jeffrey
 * Pierce On The Edge (#3090): a play's, of the personnel the player picks.
 */
function runForbidStage(step: ForbidInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  if (!stage.lead) return null;
  const { subject } = stage;
  if (subject.kind !== 'trigger' && subject.kind !== 'play') return null;
  const id = subject.kind === 'play' ? subject.pending.id : subject.pending.target.source;
  const ran = runForbid(stage.table, stage.triggerEntry, step, { id, title: cardName(stage.table, id) }, input.ids);
  if (!ran) return null;
  return { ...stage, table: ran.table, record: ran.record };
}

/** The prompt of a stage that a forbid leads. */
function forbidPrompt(step: ForbidInstruction, { table, send, played }: PromptContext): ResolveStep | undefined {
  // Janice Rand Captain's Yeoman, Jeffrey Pierce On The Edge (#3090): the personnel the player picks; with none, a
  // confirm that marks no one.
  if (step.verb !== 'stop' || step.of.kind !== 'pickedPersonnel') return undefined;
  const cards = pickedPersonnelCandidates(table, step.of, played?.id);
  return {
    step: 'orderCost',
    task: `Choose ${step.of.text}: it cannot be ${step.kill ? 'stopped or killed' : 'stopped'}${step.by === 'dilemmas' ? ' by dilemmas' : ''} until the end of this turn`,
    action: 'Choose',
    count: Math.min(1, cards.length),
    cards,
    ...(cards.length ? {} : { noPick: true as const }),
    onPay: (ids) => send({ ids }),
  };
}

/** The game half of `forbid`. */
export const forbidRunner: InstructionRunner<ForbidInstruction, ForbidRecord> = {
  recordName: () => 'forbid',
  // The personnel the use named marked (#2685, Leap of Faith).
  leadsWithoutInput: (step) => !(step.verb === 'stop' && step.of.kind === 'pickedPersonnel'),
  run: runForbidStage,
  prompt: forbidPrompt,
  records: {
    forbid: {
      isValid: (s) =>
        'mission' in s
          ? typeof s.mission === 'string' && s.mission !== ''
          : isNames(s.cards) &&
            (s.kill === undefined || s.kill === true) &&
            (s.randomSelection === undefined || s.randomSelection === true) &&
            (s.beginCombat === undefined || s.beginCombat === true) &&
            (s.byAnything === undefined || s.byAnything === true),
      clauses: (s) => {
        if ('mission' in s) return [`${s.mission} cannot be attempted again this turn`];
        if (s.beginCombat) return ['no other combat or engagement can begin this turn'];
        if (s.randomSelection)
          return [
            s.cards.length
              ? `${cardsText(s.cards)} excluded from random selections until the end of the mission attempt`
              : 'named no personnel in play',
          ];
        return [
          s.cards.length
            ? `${cardsText(s.cards)} cannot be ${s.kill ? 'killed or stopped' : 'stopped'}${s.byAnything ? '' : ' by dilemmas'} until the end of the turn`
            : 'named no personnel in play',
        ];
      },
    },
  },
};
