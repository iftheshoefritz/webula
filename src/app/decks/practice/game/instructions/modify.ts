// The game half of the instruction kind `modify` (#3229, #3167): its run, its prompt, and its record with the record's
// check and log text. Its data half is `src/lib/instructions/modify.ts`.
//
// The verb modify sets a change on cards until an end through the set primitive (`setUntil`, `game/stop.ts`). Every form
// keeps its own rule of the stage's lead in its run, so the kind runs above the guard of `runStage` that refuses an
// instruction after the lead: a form with a pick or a subject of its own leads its stage, and a form that reads the
// instruction before it (`byPickedCost`, `gainsSkillsOfPicked`, a `downloaded` selector) follows it and writes the tail's
// `modified` instead of the record.

import { type ModifyEffectInstruction, downloadTakes, modifyChangesOf, pickedAttributeChangesOf } from '../../../../../lib/effectSteps';
import type { AmountQuantity, TimedChange } from '../../../../../lib/modifiers/model';
import { SKILLS } from '../../../../../lib/missionRequirements';
import { skillLevelsOf } from '../../../../../lib/attemptAbilities';
import { skillsNowOf, skillsOfItsMissionOf } from '../../attemptAbilities';
import { commandedShipsOf, yourShipCandidates } from '../../orders';
import { personnelCandidateGroups } from '../../personnelChoice';
import { type CardInstance, facedDilemmaOf, findInstanceAnywhere, type TableState } from '../../tableReducer';
import { tableViewOf } from '../../tableView';
import type { ResolveStep } from '../../ResolvingPanel';
import { modifiedText } from '../../logWords';
import { attemptedMissionRequirementSkillsOf, withAttemptedMissionSpan } from '../../attempt';
import { ownAttributeOf, strengthCombatOf, withCombatAddition } from '../combat';
import { cardName } from '../record/entryFor';
import { isChanges, isGainedSkills, isNames } from '../record/entries';
import { gainsSkillsCandidates, modifyPickCandidates, selectedCardsOf } from '../select';
import { setUntil } from '../stop';
import type { EffectStepInput } from '../state';
import type { InstructionRunner, PromptContext, StageRun } from './stage';

/**
 * The record of a modify that leads its stage: the cards an order's change of numbers changed (#2557, Preeminent
 * Precision, Face Off), by name, and the change. A modify after the lead writes the tail's `modified` instead.
 * With `skills` (#2605, Torture), the skills each card gained, once per level, from the card named `from`.
 * `total` (#2655): an addition to the player's total of the combat in progress, no card's change; `from` names the
 * card whose printed values it added, none with no card picked. `granted` (#2913, James T. Kirk Experienced
 * Commander): each card gained the text "may be excluded from random selections" until the end of the turn.
 * `keywords` (#2949, T'Les Syrrannite): the keywords each card gained, lowercased. A `skills` with no `from` (#2949,
 * Kathryn Janeway Mostly Assimilated): a skill of the player's choice. `requirementAttributes` (#2954, Chakotay
 * Steadfast Commander): the change of each attribute requirement of the one mission of `cards`, negative: reduced.
 */
export interface ModifyRecord {
  step: 'modify';
  cards: string[];
  changes: Partial<Record<AmountQuantity, number>>;
  skills?: string[];
  from?: string;
  keywords?: string[];
  total?: true;
  granted?: true;
  requirementAttributes?: number;
}

/**
 * The verb modify on a requirement (#2954, `ModifyEffectInstruction.requirementAttributes`): each attribute requirement of the
 * attempted mission changed by `by` for each of the player's completed missions of the type `perCompletedMission`, a
 * `TimedChange` with a `reduceAttributes` `requirement` keyed to the mission card on the attempt (`setUntil`), which
 * ends with the attempt and which `requirementAttributesReductionOf` reads where the attempted mission's row is built. A
 * change of 0 adds none. Null with no attempt, which changes nothing.
 */
function runRequirementAttributesChange(
  table: TableState,
  source: { id: string; title: string },
  change: NonNullable<ModifyEffectInstruction['requirementAttributes']>,
): { table: TableState; record: ModifyRecord } | null {
  const slot = table.attempt ? table.missions[table.attempt.missionIndex] : undefined;
  const mission = slot?.mission;
  if (!mission) return null;
  const count = tableViewOf(table).missions.filter((m) => m.completed && m.type === change.perCompletedMission).length;
  const amount = change.by * count;
  if (!amount) return { table, record: { step: 'modify', cards: [], changes: {} } };
  const timed: TimedChange = {
    title: source.title,
    sourceId: source.id,
    targetId: mission.id,
    changes: {},
    requirement: { reduceAttributes: amount },
  };
  return {
    table: setUntil(table, timed),
    record: { step: 'modify', cards: [cardName(table, mission.id)], changes: {}, requirementAttributes: amount },
  };
}

/** The stage's run of a modify: the lead's record, or the tail's `modified` of a modify after the lead. */
function runModifyStage(step: ModifyEffectInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  const run: StageRun = { ...stage, tail: { ...stage.tail } };
  const { lead, state, subject } = run;
  // The verb modify of an order (#2557): the change on each card of the selector until `nextTurn` (`turnTimed`).
  // Preeminent Precision's "that ship", the ship its cost recorded; Face Off's "each of your [Vid] personnel", the
  // unstopped personnel the player commands now (`ModifyOf`).
  // Full Throttle (#2624): the ship the player picks among `yourShipCandidates`, none with no candidate; Hidden
  // Resource: each ship of the test the player commands now.
  // Warrior's Resolve (#2689): with `byPickedCost`, the cost of the card the removal before it took, after it.
  // A Royal Welcome (#2698): "That personnel", the card the download of this stage placed, where it is now; as a
  // lead it has none.
  const of = step.of;
  if (step.gainsSkillOf) {
    // Lursa Romulan Conspirator (#2865): one skill of the personnel the use named, the player's pick, on her own card
    // for the attempt; a subject with no skill gives none. Hoshi Sato Damaged Linguist (#2949): of the personnel
    // present the use named; Kathryn Janeway Mostly Assimilated (#2949): any skill.
    if (!lead || subject.kind !== 'trigger') return null;
    const { source } = subject.pending.target;
    const gainOf = step.gainsSkillOf;
    // Brathaw First Mate (#3073): those the mission the source is at requires.
    const [from] =
      gainOf.kind === 'anySkill' || gainOf.kind === 'itsMission'
        ? []
        : selectedCardsOf(gainOf, state.log[subject.pending.entry], run.table);
    const options =
      gainOf.kind === 'anySkill'
        ? SKILLS
        : gainOf.kind === 'itsMission'
          ? skillsOfItsMissionOf(run.table, source)
          : skillsNowOf(run.table, from);
    if (options.length ? typeof input.skill !== 'string' || !options.includes(input.skill) : input.skill !== undefined) return null;
    const skills = input.skill !== undefined ? [input.skill] : [];
    if (skills.length)
      run.table = setUntil(
        run.table,
        { title: subject.pending.name, sourceId: source, targetId: source, changes: {}, skills },
        step.until !== 'attempt',
      );
    run.record = {
      step: 'modify',
      cards: skills.length ? [cardName(run.table, source)] : [],
      changes: {},
      ...(skills.length ? { skills, ...(from !== undefined ? { from: cardName(run.table, from) } : {}) } : {}),
    };
    return run;
  }
  if (of.kind === 'attemptedMission') {
    // Chakotay Steadfast Commander (#2954): each attribute requirement of the attempted mission, to the end of the
    // attempt, by a count of the player's completed missions.
    if (!lead || subject.kind !== 'trigger' || !step.requirementAttributes) return null;
    const ran = runRequirementAttributesChange(
      run.table,
      { id: subject.pending.target.source, title: subject.pending.name },
      step.requirementAttributes,
    );
    if (!ran) return null;
    run.table = ran.table;
    run.record = ran.record;
    return run;
  }
  if (of.kind === 'combatTotal') {
    // Vision of Violence (#2655): an addition to the total of the combat in progress, by the card the use played,
    // of the printed values of the card the player picks (`byPickedAttributeOf`); none with no candidate. The combat
    // is another effect's, which waits for its result under this one (`strengthCombatOf`).
    if (!lead || subject.kind === 'resolving') return null;
    const combat = strengthCombatOf(run.table);
    if (!combat) return null;
    const by =
      subject.kind === 'order'
        ? { title: subject.pending.name, sourceId: subject.pending.id }
        : subject.kind === 'trigger'
          ? { title: subject.pending.name, sourceId: subject.pending.target.source }
          : null;
    if (!by) return null;
    const pick = step.byPickedAttributeOf;
    const sources = pick ? modifyPickCandidates(run.table, pick) : [];
    const ids = Array.isArray(input.ids) ? input.ids : [];
    if (sources.length ? ids.length !== 1 || !sources.some((c) => c.id === ids[0]) : ids.length) return null;
    const source = sources.find((c) => c.id === ids[0]);
    // I.K.S. Lukara (#3067): the values of its own card, as the table reads them now.
    const ownAmount = step.byOwnAttribute ? ownAttributeOf(run.table, by.sourceId, step.byOwnAttribute) : 0;
    const own = step.byOwnAttribute ? Object.fromEntries(Object.keys(step.changes).map((q) => [q, ownAmount])) : null;
    const changes = pick ? pickedAttributeChangesOf(step, source?.card) : pickedAttributeChangesOf(step, own);
    const amount = Object.values(changes).reduce((sum, n) => sum + (n ?? 0), 0);
    if (amount) run.table = withCombatAddition(run.table, combat, amount, by);
    const fromId = source?.id ?? (step.byOwnAttribute ? by.sourceId : undefined);
    run.record = { step: 'modify', cards: [], changes, total: true, ...(fromId ? { from: cardName(run.table, fromId) } : {}) };
    return run;
  }
  // Arridor "Great Sage" (#2949): the skills of the card the reveal before it revealed, with the reveal.
  const afterPick = step.byPickedCost !== undefined || step.gainsSkillsOfPicked !== undefined;
  const follows = afterPick || of.kind === 'downloaded';
  // Delegated Assignment (#2636): a trigger's change of the personnel its use named (`eventSubject`), still in play.
  // T'Les Syrrannite (#2949): of the personnel present it named (`presentSubject`); Arridor: of its own card. Karyn
  // Archer Displaced Descendant, Gabriel Bell American Hero (#2974): of each personnel of a test the player commands.
  const order = subject.kind === 'order' && of.kind !== 'eventSubject' ? subject.pending : null;
  const trigger =
    subject.kind === 'trigger' &&
    (of.kind === 'eventSubject' || of.kind === 'presentSubject' || of.kind === 'thisCard' || of.kind === 'commandedPersonnel')
      ? subject.pending
      : null;
  // A "when you play" change (#2902, Stadi Focused, Ruk Old One Servitor): by the played card. A play records no cost ship.
  const played = subject.kind === 'play' && of.kind !== 'eventSubject' && of.kind !== 'costShip' ? subject.pending : null;
  const by = order
    ? { title: order.name, sourceId: order.id }
    : played
      ? { title: played.name, sourceId: played.id }
      : trigger && { title: trigger.name, sourceId: trigger.target.source };
  if (!by) return null;
  if (lead ? afterPick : !follows) return null;
  let targets: CardInstance[];
  if (of.kind === 'costShip') targets = run.table.missions.flatMap((s) => s.ships).filter((c) => c.id === order?.ship);
  else if (of.kind === 'commandedShips') targets = commandedShipsOf(run.table, of.test);
  else if (of.kind === 'eventSubject' || of.kind === 'presentSubject') {
    const named = trigger ? selectedCardsOf(of, state.log[trigger.entry], run.table) : [];
    targets = personnelCandidateGroups(run.table)
      .flatMap((g) => g.cards.map((c) => c.card))
      .filter((c) => named.includes(c.id));
  } else if (of.kind === 'downloaded') targets = run.downloaded.flatMap((c) => findInstanceAnywhere(run.table, c.id)?.instance ?? []);
  else if (of.kind === 'yourShip') {
    const ships = yourShipCandidates(run.table, of);
    const ids = Array.isArray(input.ids) ? input.ids : [];
    if (ships.length ? ids.length !== 1 || !ships.some((c) => c.id === ids[0]) : ids.length) return null;
    targets = ships.filter((c) => c.id === ids[0]);
  } else if (of.kind === 'thisCard') {
    // Koral Dour Smuggler (#2910): "he is attributes +2", the played card itself, where it is now; a prevent's
    // own card is not modelled. Arridor "Great Sage" (#2949): a trigger's source card. Four of Twelve
    // Standardization Drone, I.S.S. Avenger Admiral's Ship (#3051): an order's own card, kept to the end of the turn
    // where it is now, stopped or moved.
    const id = order ? order.id : played ? played.id : trigger?.target.source;
    if (id === undefined) return null;
    targets = [id].flatMap((c) => findInstanceAnywhere(run.table, c)?.instance ?? []);
  } else
    targets = personnelCandidateGroups(run.table)
      .flatMap((g) => g.cards.map((c) => c.card))
      .filter((c) => downloadTakes({ test: of.test }, c.card));
  // Torture (#2605): the printed skills of the card of `gainsSkillsOf` the player picks, none with no candidate. The
  // pick is the instruction's input, so the instruction leads its stage.
  let skills: string[] = [];
  let from: string | undefined;
  if (step.gainsSkillsOf) {
    const sources = gainsSkillsCandidates(run.table, step.gainsSkillsOf);
    const ids = Array.isArray(input.ids) ? input.ids : [];
    if (!lead || (sources.length ? ids.length !== 1 || !sources.some((c) => c.id === ids[0]) : ids.length)) return null;
    const source = sources.find((c) => c.id === ids[0]);
    if (source) {
      skills = skillLevelsOf(source.card?.skills);
      from = cardName(run.table, source.id);
    }
  }
  // Arridor "Great Sage" (#2949): the printed skills of the revealed card, when it passes the test.
  if (step.gainsSkillsOfPicked && run.picked && downloadTakes({ test: step.gainsSkillsOfPicked }, run.picked.card)) {
    skills = skillLevelsOf(run.picked.card?.skills);
    from = cardName(run.table, run.picked.id);
  }
  // Wixiban Old Friend (#2954): one level of each skill the attempted mission's requirements name.
  if (step.gainsRequirementSkillsOfAttemptedMission) skills = attemptedMissionRequirementSkillsOf(run.table);
  // A change of 0 adds no `turnTimed` entry (#2689): a removed card that is no [Kli] personnel changes no ship.
  // Wixiban Old Friend (#2954): the attempted mission's span added to each quantity of `bySpanOfAttemptedMission`.
  const changes = withAttemptedMissionSpan(modifyChangesOf(step, run.picked?.card), step.bySpanOfAttemptedMission, run.table);
  // A gained text (#2913, Kirk's "may be excluded from random selections") is a change with no number.
  const grants = step.grantsExclusionFromRandomSelections === true;
  // T'Les Syrrannite (#2949): a gained keyword is a change with no number too.
  const keywords = step.gainsKeywords ?? [];
  const changed = Object.keys(changes).length || skills.length || grants || keywords.length ? targets : [];
  // Rom Younger Brother (#2975): "until the end of the dilemma", keyed to the faced dilemma, which
  // `pruneDilemmaTimed` drops when it is no longer faced.
  const faced = step.until === 'dilemma' ? facedDilemmaOf(run.table)?.id : undefined;
  for (const target of changed)
    run.table = setUntil(
      run.table,
      {
        ...by,
        targetId: target.id,
        changes: { ...changes },
        ...(skills.length ? { skills: [...skills] } : {}),
        ...(keywords.length ? { keywords: [...keywords] } : {}),
        ...(grants ? { mayExcludeFromRandomSelections: true as const } : {}),
        ...(faced !== undefined ? { untilDilemma: faced } : {}),
      },
      step.until === undefined,
    );
  const modified = {
    cards: changed.map((c) => cardName(run.table, c.id)),
    changes,
    ...(skills.length ? { skills } : {}),
    ...(from ? { from } : {}),
    ...(keywords.length && changed.length ? { keywords } : {}),
    ...(grants && changed.length ? { granted: true as const } : {}),
  };
  if (lead) run.record = { step: 'modify', ...modified };
  else run.tail.modified = modified;
  return run;
}

/** The prompt of a stage that a modify leads. */
function modifyPrompt(step: ModifyEffectInstruction, { table, game, send, pendingTrigger }: PromptContext): ResolveStep {
  // Kathryn Janeway Mostly Assimilated (#2949): any skill.
  if (step.gainsSkillOf?.kind === 'anySkill')
    return { step: 'chooseSkill', prompt: 'Choose a skill to gain', skills: SKILLS, onChoose: (skill) => send({ skill }) };
  // Brathaw First Mate (#3073): a skill the mission the source is at requires; with none, a confirm that gains none.
  if (step.gainsSkillOf?.kind === 'itsMission') {
    const skills = skillsOfItsMissionOf(table, pendingTrigger?.target.source);
    if (skills.length) return { step: 'chooseSkill', prompt: 'Choose a skill to gain', skills, onChoose: (skill) => send({ skill }) };
  }
  // Lursa Romulan Conspirator (#2865): one skill of the personnel the use named; with none, a confirm that gains none.
  // Hoshi Sato Damaged Linguist (#2949): of the personnel present the use named.
  if (step.gainsSkillOf && step.gainsSkillOf.kind !== 'itsMission') {
    const used = pendingTrigger ? game.log[pendingTrigger.entry] : undefined;
    const from = selectedCardsOf(step.gainsSkillOf, used, table)[0];
    const card = from === undefined ? undefined : findInstanceAnywhere(table, from)?.instance;
    const skills = skillsNowOf(table, from);
    if (skills.length) return { step: 'chooseSkill', ...(card ? { card } : {}), skills, onChoose: (skill) => send({ skill }) };
  }
  // Full Throttle (#2624): the player picks the ship among the candidates; with none, a confirm that changes none.
  if (step.of.kind === 'yourShip') {
    const ships = yourShipCandidates(table, step.of);
    return {
      step: 'orderCost',
      task: `Choose ${step.of.text}: ${step.text}`,
      action: 'Apply',
      count: Math.min(1, ships.length),
      cards: ships,
      ...(ships.length ? {} : { noPick: true as const }),
      onPay: (ids) => send({ ids }),
    };
  }
  // Torture (#2605): the player picks the card whose skills the targets gain; with none, a confirm that gives none.
  if (step.gainsSkillsOf) {
    const sources = gainsSkillsCandidates(table, step.gainsSkillsOf);
    return {
      step: 'orderCost',
      task: `Choose ${step.gainsSkillsOf.text}: ${step.text}`,
      action: 'Apply',
      count: Math.min(1, sources.length),
      cards: sources,
      ...(sources.length ? {} : { noPick: true as const }),
      onPay: (ids) => send({ ids }),
    };
  }
  // Vision of Violence (#2655): the player picks the card whose printed values are added; with none, a confirm that
  // adds nothing.
  if (step.byPickedAttributeOf) {
    const sources = modifyPickCandidates(table, step.byPickedAttributeOf);
    return {
      step: 'orderCost',
      task: `Choose ${step.byPickedAttributeOf.text}: ${step.text}`,
      action: 'Add',
      count: Math.min(1, sources.length),
      cards: sources,
      ...(sources.length ? {} : { noPick: true as const }),
      onPay: (ids) => send({ ids }),
    };
  }
  // Preeminent Precision, Face Off (#2557): a confirm in the card's words, which the definition keeps to one short
  // clause (#2660), so it serves as the prompt.
  return {
    step: 'orderCost',
    task: step.text.charAt(0).toUpperCase() + step.text.slice(1),
    action: 'Apply',
    count: 0,
    noPick: true,
    cards: [],
    onPay: () => send({}),
  };
}

/** The game half of `modify`. */
export const modifyRunner: InstructionRunner<ModifyEffectInstruction, ModifyRecord> = {
  recordName: () => 'modify',
  leadsWithoutInput: (step) =>
    // The change of the personnel the use named (#2636, Delegated Assignment).
    step.of.kind === 'eventSubject' ||
    // The keyword the personnel present the use named gains (#2949, T'Les Syrrannite).
    (step.of.kind === 'presentSubject' && !step.gainsSkillOf) ||
    // The attempted mission's attribute requirements (#2954, Chakotay Steadfast Commander), and the span and
    // requirement skills of that mission on the trigger's own card (#2954, Wixiban Old Friend).
    step.of.kind === 'attemptedMission' ||
    (step.of.kind === 'thisCard' && !step.may && (!!step.bySpanOfAttemptedMission || !!step.gainsRequirementSkillsOfAttemptedMission)) ||
    // Set numbers on the trigger's own card (#2799, Tugat, Richard Castillo Assuming Command): nothing to pick.
    (step.of.kind === 'thisCard' &&
      !step.may &&
      !step.gainsSkillOf &&
      !step.gainsSkillsOf &&
      !step.byPickedAttributeOf &&
      Object.keys(step.changes).length > 0) ||
    // Set numbers on each personnel of a test the player commands (#2974, Karyn Archer Displaced Descendant).
    (step.of.kind === 'commandedPersonnel' &&
      !step.may &&
      !step.gainsSkillOf &&
      !step.gainsSkillsOf &&
      !step.byPickedAttributeOf &&
      !step.byPickedCost &&
      Object.keys(step.changes).length > 0),
  run: runModifyStage,
  prompt: modifyPrompt,
  records: {
    modify: {
      isValid: (s) =>
        isNames(s.cards) &&
        isChanges(s.changes) &&
        (s.requirementAttributes === undefined || (Number.isInteger(s.requirementAttributes) && s.requirementAttributes !== 0)) &&
        (s.total === true
          ? s.skills === undefined && (s.from === undefined || (typeof s.from === 'string' && s.from !== ''))
          : s.total === undefined && isGainedSkills(s)),
      // Preeminent Precision, Face Off (#2557): "made U.S.S. Defiant Range +2", "made Joret Dal attributes +1".
      clauses: (s) => [modifiedText(s)],
    },
  },
};
