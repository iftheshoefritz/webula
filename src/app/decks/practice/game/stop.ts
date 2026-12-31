// The verb stop of the shared interpreter (#2315, Glossary › stopped, p. 19), on its set primitive: a status set on
// cards by id. The primitive is internal to the interpreter: no card row names it, and no instruction kind is one. It goes
// through the table's `setStopped`.
//
// The verb gain of an attempt ability (#2331, Play and Draw Cards › Skills, p. 9) sets a characteristic until an end
// on the same primitive, `setUntil`: a `TimedChange` on the attempt, which the attribute and skill readers add and
// `endAttempt`, or the end of its dilemma, ends. A `modify` instruction's change goes the same way.
//
// The record keeps the shape the one-card kind wrote before the verb, so a saved game's log, its events and its replays
// read the same: `stopUsers` for the users of the cover (#2263, Hostile Takeover), with the cards it stopped by name.
// `stoppedEventsOf` (`gameEvents.ts`) reads it back as one `stopped` event, not by a dilemma.
//
// The verb unstop (#2347) is the same primitive with `stopped: false`, the status of Glossary › stopped (p. 19) cleared
// by a card's text before the turn's end does it: "At this time, all stopped cards commanded by all players become
// unstopped" (3. Discard Excess Cards, p. 13). Its record keeps the shape the kind wrote before, `unstop` with the
// cards by name, and `stoppedEventsOf` reads it back as one `unstopped` event.

import {
  downloadTakes,
  unstopPickFits,
  type CardSelector,
  type ForbidInstruction,
  type LoseCharacteristicInstruction,
  type ModifyEffectInstruction,
  type PickedPersonnelOf,
  type StopInstruction,
  type UnstopInstruction,
} from '../../../../lib/effectSteps';
import type { TimedChange } from '../../../../lib/modifiers/model';
import { cannotBeStoppedOn, findInstanceAnywhere, tableReducer, type CardInstance, type TableState } from '../tableReducer';
import type { EffectRecordStepName, EffectStepRecord, RecordEntry } from './record/entries';
import { cardName } from './record/entryFor';
import { selectedCardsOf } from './select';
import { requirementSubtractOptionsOf } from '../attempt';
import { tableViewOf } from '../tableView';
import { presentPersonnelOf } from '../triggers';
import { personnelCandidateGroups, presentPersonnelGroups } from '../personnelChoice';

/** A status the set primitive sets. Stopped is the one a verb sets today. */
export type CardStatus = { stopped: boolean };

/** Sets `status` on the cards `ids` (the set primitive); none changes nothing. */
export const setStatus = (table: TableState, ids: readonly string[], status: CardStatus): TableState =>
  ids.length ? tableReducer(table, { type: 'setStopped', ids: [...ids], stopped: status.stopped }) : table;

/**
 * Sets `change` on the attempt until its end (the set primitive of a characteristic); no attempt changes nothing. With
 * `untilTurnEnd` (#2398) it is set on the table's `turnTimed` instead, "until the end of the turn", which outlasts the
 * attempt.
 */
export const setUntil = (table: TableState, change: TimedChange, untilTurnEnd = false): TableState =>
  untilTurnEnd
    ? { ...table, turnTimed: [...(table.turnTimed ?? []), change] }
    : table.attempt
      ? { ...table, attempt: { ...table.attempt, timed: [...(table.attempt.timed ?? []), change] } }
      : table;

/** The name of a stop's record, by its selector: the record name of the one-card kind it replaced. */
export const stopRecordName = (of: StopInstruction['of']): Extract<EffectRecordStepName, 'stopUsers'> => {
  switch (of.kind) {
    case 'randomPresent':
    case 'coverUsers':
    case 'commanded':
    case 'commandedNotOwned':
    case 'namedPersonnel':
    case 'eventSubject':
    case 'presentSubject':
    case 'thisCard':
    case 'staffedShipsHere':
    case 'awayTeamHere':
    case 'wasOnThis':
      return 'stopUsers';
  }
};

/**
 * Stops the personnel of the instruction's selector that are still on the table and unstopped; one already stopped, or gone,
 * is not stopped again. None to stop stops no one, and the record says so. `randomPresent` (#2960) stops the one at
 * `roll`, a number from 0 to 1 the page rolled (`withShuffleOrders`), of the unstopped personnel present with
 * `sourceId`, that one among them, so undo, redo and a reload stop the same one; null with some and no roll.
 */
export function runStop(
  table: TableState,
  used: RecordEntry | undefined,
  step: StopInstruction,
  sourceId?: string,
  roll?: unknown,
): { table: TableState; record: EffectStepRecord } | null {
  if (step.of.kind === 'randomPresent') {
    const candidates = presentPersonnelOf(table, sourceId).filter((id) => !cannotBeStoppedOn(table, id));
    if (!candidates.length) return { table, record: { step: stopRecordName(step.of), cards: [] } };
    if (typeof roll !== 'number' || !(roll >= 0 && roll < 1)) return null;
    const id = candidates[Math.floor(roll * candidates.length)];
    return { table: setStatus(table, [id], { stopped: true }), record: { step: stopRecordName(step.of), cards: [cardName(table, id)] } };
  }
  const of: CardSelector = step.of;
  const ids = selectedCardsOf(of, used, table, sourceId).filter((id) => {
    const found = findInstanceAnywhere(table, id)?.instance;
    return !!found && found.card?.type === 'personnel' && !found.stopped && !cannotBeStoppedOn(table, id);
  });
  return {
    table: setStatus(table, ids, { stopped: true }),
    record: { step: stopRecordName(of), cards: ids.map((id) => cardName(table, id)) },
  };
}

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
): { table: TableState; record: EffectStepRecord } {
  const ids = selectedCardsOf(step.target, used, table, source.id).filter(
    (id) => findInstanceAnywhere(table, id)?.instance.card?.type === 'personnel',
  );
  let next = table;
  for (const id of ids)
    next = setUntil(next, { title: source.title, sourceId: source.id, targetId: id, changes: {}, cannotUse: true }, true);
  return { table: next, record: { step: 'lose', cards: ids.map((id) => cardName(table, id)) } };
}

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
): { table: TableState; record: EffectStepRecord } | null {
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
 * The verb lose on a requirement (#2672, `LoseRequirementSkillInstruction`): one level of the skill `skill`, the player's pick
 * among `requirementSubtractOptionsOf`, lost from the requirements of the attempted mission, a `TimedChange` with a
 * `subtract` `requirement` keyed to the mission card on the attempt (`setUntil`), which ends with the attempt. Null for
 * a pick that is not one of them, or with no attempt, which changes nothing.
 */
export function runSubtractRequirement(
  table: TableState,
  source: { id: string; title: string },
  skill: unknown,
): { table: TableState; record: EffectStepRecord } | null {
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

/**
 * The verb modify on a requirement (#2954, `ModifyEffectInstruction.requirementAttributes`): each attribute requirement of the
 * attempted mission changed by `by` for each of the player's completed missions of the type `perCompletedMission`, a
 * `TimedChange` with a `reduceAttributes` `requirement` keyed to the mission card on the attempt (`setUntil`), which
 * ends with the attempt and which `requirementAttributesReductionOf` reads where the attempted mission's row is built. A
 * change of 0 adds none. Null with no attempt, which changes nothing.
 */
export function runRequirementAttributesChange(
  table: TableState,
  source: { id: string; title: string },
  change: NonNullable<ModifyEffectInstruction['requirementAttributes']>,
): { table: TableState; record: EffectStepRecord } | null {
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

/**
 * Unstops the player's pick `picked` of the candidates of an unstop (#2020, #2197): distinct, no more than the instruction
 * takes (`upTo`, twice that for Fel Hands-on's two groups, every candidate for `each` and `anyNumber`), in two equal
 * groups for `pairedWith`, and each of a different species for `differentSpecies`. Null for a pick that does not fit,
 * which changes nothing. A pick of none is a use that unstops no one.
 */
export function runUnstop(
  table: TableState,
  step: UnstopInstruction,
  candidates: readonly CardInstance[],
  picked: unknown,
): { table: TableState; record: EffectStepRecord } | null {
  if (!Array.isArray(picked)) return null;
  const ids = [...new Set(picked as unknown[])];
  const allowed = new Map(candidates.map((c) => [c.id, c]));
  const most = step.pairedWith ? step.upTo * 2 : step.each || step.anyNumber ? candidates.length : step.upTo;
  if (ids.length !== picked.length || ids.length > most || !ids.every((id) => typeof id === 'string' && allowed.has(id))) return null;
  const unstopped = ids as string[];
  if (
    !unstopPickFits(
      step,
      unstopped.map((id) => allowed.get(id)!.card),
    )
  )
    return null;
  return {
    table: setStatus(table, unstopped, { stopped: false }),
    record: { step: 'unstop', cards: unstopped.map((id) => cardName(table, id)) },
  };
}
