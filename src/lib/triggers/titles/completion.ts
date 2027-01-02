// The helpers of the completion triggers (#1903): "When you complete a mission, … score N points." The rows are in
// the card definitions (`src/lib/cards/`, #1999).

import { downloadTakes, score, type DownloadTest, type Instruction } from '../../effectSteps';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';
import { personnel, viewCardTitleOf } from '../../tableView';
import type { TableView, ViewMission, ViewShip, ViewTableCard } from '../../tableView';
import { triggered } from '../../cards/actionAbilities';
import type { AbilityInput } from '../../cards/model';
import { triggerRow, type GameEventOf, type TriggerEvent, type TriggerExtra, type TriggerSource } from '../model';

// A mission whose keywords hold "Nebula." (#1904).
export const isNebula = (m: ViewMission | undefined): boolean =>
  !!m?.card &&
  String(m.card.row?.keywords ?? '')
    .toLowerCase()
    .split('.')
    .some((k) => k.trim() === 'nebula');

/** "When you complete …, score `points` points.": the row of `text`, from `source`, on a completion `event` passes. */
export const scoreOnCompletion = (
  text: string,
  source: TriggerSource,
  event: Omit<TriggerEvent<'missionCompleted'>, 'kind'>,
  points: number,
  extra: TriggerExtra = {},
): AbilityInput =>
  triggered({ when: 'mission.completed' }, triggerRow(text, source, { kind: 'missionCompleted', ...event }, [score(points)], extra));

/** "…, if this ship is at that mission": the completed mission is the source's. */
export const atThatMission: NonNullable<TriggerEvent<'missionCompleted'>['where']> = (event, { sourceSlot }) =>
  sourceSlot?.index === event.missionIndex;

/**
 * A mission's "When you complete this mission, …" (#2822), a trigger of step 5.d (Glossary › attempting missions, p. 16):
 * the row of the clause `text` from the mission card, with `steps`. `where` adds a condition to `atThatMission`.
 */
export const onThisCompleted = (
  text: string,
  steps: Instruction[],
  extra: TriggerExtra & { where?: NonNullable<TriggerEvent<'missionCompleted'>['where']> } = {},
): AbilityInput => {
  const { where = atThatMission, ...rest } = extra;
  return triggered({ when: 'mission.completed' }, triggerRow(text, 'mission', { kind: 'missionCompleted', where }, steps, rest));
};

/** "Here", at this mission as it is completed (#2822): a card of its away team or crews passes `test`, stopped or not. */
export const completedWithHere =
  (test: DownloadTest[]): NonNullable<TriggerEvent<'missionCompleted'>['where']> =>
  (event, context) =>
    atThatMission(event, context) &&
    !!context.sourceSlot &&
    [...context.sourceSlot.awayTeam, ...context.sourceSlot.ships.flatMap((s) => s.crew)].some((c) => downloadTakes({ test }, c.row));

/** The ship "completing" this mission (#2822) has a card aboard that passes `test`: the ship an involved personnel is aboard. */
export const completedWithAboard =
  (test: DownloadTest[]): NonNullable<TriggerEvent<'missionCompleted'>['where']> =>
  (event, context) =>
    atThatMission(event, context) &&
    !!context.sourceSlot?.ships
      .find((s) => s.crew.some((c) => event.involved.includes(c.id)))
      ?.crew.some((c) => downloadTakes({ test }, c.row));

/** "…, if your personnel completing it have `count` `skill`" (#2822): the levels of the involved personnel, added up. */
export const completedHaving =
  (count: number, skill: string): NonNullable<TriggerEvent<'missionCompleted'>['where']> =>
  (event, context) =>
    atThatMission(event, context) &&
    personnel(context.view, { unstopped: false })
      .filter((p) => event.involved.includes(p.id))
      .reduce((n, p) => n + (p.skills?.[SKILL_INDEX[skill]] ?? 0), 0) >= count;

/**
 * "When a player completes a mission involving that named personnel" (#3276, Singular Purpose): a personnel involved has
 * the card title the source named (`ViewCard.named`), in any case (Glossary › naming cards, p. 18), at any mission. A
 * source that named nothing matches nothing.
 */
export const completedInvolvingNamed: NonNullable<TriggerEvent<'missionCompleted'>['where']> = (event, { view, source }) => {
  const named = source?.named?.toLowerCase();
  return !!named && personnel(view, { unstopped: false }).some((p) => event.involved.includes(p.id) && viewCardTitleOf(p) === named);
};

/**
 * "…, if this ship is at that mission and …" (#2942): the source is a ship of the completed mission's ship row whose
 * view, its crew with it, passes `test`. U.S.S. Enterprise-D Federation Flagship's three [Cmd] aboard, Diplomatic
 * Envoy's staffed ship (`ViewCard.staffed`) and its Commander aboard (`hasCommanderAboard`).
 */
export const thisShipAtThatMission =
  (test: (ship: ViewShip) => boolean): NonNullable<TriggerEvent<'missionCompleted'>['where']> =>
  (event, context) => {
    if (!atThatMission(event, context)) return false;
    const ship = context.sourceSlot?.ships.find((s) => s.id === context.source?.id);
    return !!ship && test(ship);
  };

/**
 * "When this personnel uses `skill` to complete a mission" (#2942, Daneeka Reassuring Physician): the source's entry of
 * the cover names the skill. With `cover: 'user'`, so the completion asks for the cover.
 */
export const usesSkill =
  (skill: string): NonNullable<TriggerEvent<'missionCompleted'>['where']> =>
  (event, { source }) =>
    (event.usedSkills ?? []).some((u) => u.id === source?.id && u.skills.some((s) => s.toLowerCase() === skill.toLowerCase()));

/**
 * The users of a completion's cover (#2283) as the view holds them: each personnel of an away team or a crew whose id the
 * event's `usedSkills` names, with the ship it is aboard, if any. An event from before the cover names none.
 */
export function coverUsersOf(event: GameEventOf<'missionCompleted'>, view: TableView): { card: ViewTableCard; ship?: ViewShip }[] {
  const ids = new Set((event.usedSkills ?? []).map((u) => u.id));
  return view.missions.flatMap((m) => [
    ...m.awayTeam.filter((c) => ids.has(c.id)).map((card) => ({ card })),
    ...m.ships.flatMap((ship) => ship.crew.filter((c) => ids.has(c.id)).map((card) => ({ card, ship }))),
  ]);
}

/**
 * A user of the cover whose card passes one of the tests of a download's fields (#2283): "your Hologram", "Vorta". With
 * `others`, a user other than the source card: Solbor's "your Kai, other Prylar, or Vedek".
 */
export const coverUserPasses =
  (test: DownloadTest[], options: { others?: true } = {}): NonNullable<TriggerEvent<'missionCompleted'>['where']> =>
  (event, { view, source }) =>
    coverUsersOf(event, view).some(({ card }) => (!options.others || card.id !== source?.id) && downloadTakes({ test }, card.row));
