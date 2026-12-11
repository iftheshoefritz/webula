// The attempt abilities the table offers (#1835): the rows of `src/lib/attemptAbilities` of each unstopped personnel
// of the attempting group (the away team at a planet mission, the crew of the attempting ship at a space mission),
// while the attempted mission passes the row's condition and the row's use limit allows another use this turn. Derived
// from the table and the log, never stored. The attempt strip shows one button each (`attempt-ability`).
//
// Since #1956 a row of source `core` is offered from a card of its title in the core, once per unstopped personnel of
// the attempting group, each offer with its own `targetId`. Since #2005 each row is a "While" action of its card's
// definition, offered while the span its ability opens `during` holds (`spansOf` of `timing.ts`): `attemptingMission`
// for the whole attempt, `facingDilemma` while a dilemma is faced (`facedDilemmaOf`). The rules limit a "While" action
// to no number of uses: only its own `limit` applies.
//
// A `gain` row (#1958, #2331) needs the player's pick of a skill too: `gainSkillOptionsOf` lists the skills its target
// has on the table now, which the reducer checks the pick against. A `replace` row (#2085) is offered once per
// unstopped personnel of the group with its keyword, while the discard pile holds one to replace it with
// (`replaceOptionsOf`), the reducer's check of the player's pick.
//
// An `examine` row (#2194, #2307), of the top dilemma, is offered only at step 3.b of a bot attempt (`aboutToRevealEventOf`): before it
// the top card is not yet the one about to be revealed, and after the flip it is face up. A row with `presentWith`
// needs that many other unstopped personnel of the group whose printed cards pass its card test (#2312).

import { cardDisplayName } from '../../../lib/cardCount';
import { attemptAbilitiesOfTitle, examineStepOf, examinesTopDilemma, gainsSkill, replaceStepOf, sourceOf, windowOf, type AttemptAbility, type ModifyStep, type ReplaceStep } from '../../../lib/attemptAbilities';
import { cardDefinitionOf, type Span } from '../../../lib/cards';
import { downloadTakes } from '../../../lib/effectSteps';
import { groupOf, keywordsOf, skillsGainedOf, timedSkillsOf } from '../../../lib/modifiers';
import { SKILLS } from '../../../lib/missionRequirements';
import { missions } from '../../../lib/tableView';
import type { RecordEntry } from './game/record/entries';
import { abilityUsable } from './game/record/facts';
import { costCandidates, costPayable, discardPileCards } from './orders';
import { costPartsOf, type OrderCost } from '../../../lib/orderModels';
import { facedDilemmaOf, type CardInstance, type TableState } from './tableReducer';
import { spanHolds, spansOf } from './timing';
import { modifierCardOf, tableReadOf, tableViewOf } from './tableView';
import { aboutToRevealEventOf } from './gameEvents';

/** One offer: the card, its ability, and the card the ability's change goes to. */
export interface AttemptAbilityOffer {
  id: string;
  name: string;
  ability: AttemptAbility;
  /** The card the `modify` step changes: the card itself, the ship it is aboard, or the chosen personnel. */
  targetId: string;
  targetName: string;
}

/** The attempting group: the personnel of the away team, or of the attempting ship's crew, and that ship. */
export function attemptingGroupOf(table: TableState): { cards: CardInstance[]; ship?: CardInstance } | null {
  const attempt = table.attempt;
  if (!attempt) return null;
  const slot = table.missions[attempt.missionIndex];
  if (!slot) return null;
  if (attempt.shipId !== undefined) {
    const ship = slot.ships.find((s) => s.id === attempt.shipId);
    return ship ? { cards: ship.crew ?? [], ship } : null;
  }
  return { cards: slot.awayTeam };
}

const nameOf = (c: CardInstance): string => (c.card ? cardDisplayName(c.card) : c.id);

/** The step of an ability that changes numbers, if any. */
export const modifyStepOf = (a: AttemptAbility): ModifyStep | undefined => a.steps.find((s): s is ModifyStep => s.kind === 'modify');

/** Whether an ability's change goes to a personnel of the group the player chooses, one offer each. */
export const targetsChosenPersonnel = (a: AttemptAbility): boolean =>
  a.steps.some((s) => s.kind === 'replace' || ((s.kind === 'modify' || s.kind === 'gain') && s.target === 'chosenPersonnel'));

/**
 * Whether the card `id` of the table has the keyword of a `replace` step (#2085), as the table reads it: its printed
 * keywords after the keyword changes in force (`keywordsOf`), so a Drone that lost the keyword is not one. Never its name.
 */
function hasKeywordOnTable(table: TableState, id: string, keyword: string): boolean {
  const { view } = tableReadOf(table);
  const place = groupOf(view, id);
  return !!place && keywordsOf(view, place.card).includes(keyword.toLowerCase());
}

/**
 * The cards of the discard pile a `replace` step (#2085) may put in the place of its target: each personnel with the
 * step's printed keyword, never one removed from the game. The reducer checks the player's pick against it.
 */
export const replaceOptionsOf = (table: TableState, step: ReplaceStep): CardInstance[] =>
  discardPileCards(table).filter((c) => downloadTakes({ test: [{ types: ['personnel'], keywords: [step.keyword.toLowerCase()] }] }, c.card));

/**
 * The skills a `gain` step of `skillItHas` may give the personnel `targetId` of the attempting group (#1958): the skills it has
 * on the table now, its printed ones, those the table gives it (`skillsGainedOf`, #1836) and those an earlier use
 * gave it (`timedSkillsOf`), each once, in `SKILLS` order. Empty for a card that is not an unstopped personnel of the
 * group: "a skill he or she already has", so a skill it lacks is never offered.
 */
export function gainSkillOptionsOf(table: TableState, targetId: string): string[] {
  const card = attemptingGroupOf(table)?.cards.find((c) => c.id === targetId);
  if (!card?.card || card.stopped || String(card.card.type ?? '').toLowerCase() !== 'personnel') return [];
  const { view } = tableReadOf(table);
  const has = [String(card.card.skills ?? ''), ...skillsGainedOf(view, modifierCardOf(card)), ...timedSkillsOf(view, card.id)].join(' ').toLowerCase();
  return SKILLS.filter((s) => new RegExp(`\\b${s.toLowerCase()}\\b`).test(has));
}

/**
 * The "While ... facing a dilemma" offers of the table (#2070), as the revealed dilemma shows them: a `gain` one
 * only when its target has a skill to gain. A Resolve stops at a moment between a dilemma's actions where one exists.
 */
export function facingDilemmaOffersOf(state: { table: TableState; log: RecordEntry[] }): AttemptAbilityOffer[] {
  return attemptAbilitiesOf(state).filter(
    (o) => windowOf(o.ability) === 'facingDilemma' && (!gainsSkill(o.ability) || gainSkillOptionsOf(state.table, o.targetId).length > 0),
  );
}

/**
 * The span during which an attempt ability may be used (#2005): the `during` of the "While" that opens its ability in
 * its card's definition, `attemptingMission` or `facingDilemma`. A row with no definition (an invented card of a test)
 * reads its `window`.
 */
export function spanOfAttemptAbility(a: AttemptAbility): Span | undefined {
  const ability = cardDefinitionOf(a.title)?.abilities.filter((x) => x.model?.concern === 'attemptAbility')[a.index];
  if (ability) return 'while' in ability.opens ? ability.opens.during : undefined;
  return windowOf(a) === 'facingDilemma' ? 'facingDilemma' : 'attemptingMission';
}

/**
 * Whether the hand holds the cards each `discardFromHand` part of a cost takes (#2085): Mardel Overseer's "discard a
 * personnel from hand" is not offered with no personnel in hand. "You cannot play these cards unless you pay all of
 * their costs" (Play and Draw Cards › Paying Costs, p. 8).
 */
const handCanDiscard = (table: TableState, cost: OrderCost, sourceId: string): boolean =>
  costPartsOf(cost).every((part) => part.kind !== 'discardFromHand' || costCandidates(table, part, sourceId).length >= part.count);

/**
 * The offers of the table (#1835): each ability of each unstopped personnel of the attempting group whose mission
 * condition holds and whose limit allows another use this turn, in the group's order, then the abilities of the
 * core's cards (#1956), one per chosen personnel. An ability that changes the ship it is aboard needs a ship: at a
 * planet mission it is not offered. Each is offered while its span holds (`spanOfAttemptAbility`).
 */
export function attemptAbilitiesOf(state: { table: TableState; log: RecordEntry[] }): AttemptAbilityOffer[] {
  const { table, log } = state;
  const group = attemptingGroupOf(table);
  if (!group) return [];
  const missionIndex = table.attempt!.missionIndex;
  const spans = spansOf(table);
  // A row's own `per: 'dilemma'` limit counts the uses on the faced dilemma (#2075).
  const faced = facedDilemmaOf(table)?.id;
  let view: ReturnType<typeof tableViewOf> | null = null;
  const missionPasses = (a: AttemptAbility) => !a.mission || missions((view ??= tableViewOf(table)), { ...a.mission, index: missionIndex }).length > 0;
  const personnel = group.cards.filter((c) => !c.stopped && !!c.card && String(c.card.type ?? '').toLowerCase() === 'personnel');
  // "Present with three of your personnel who each have a cost of 2" (#2194, #2312): the others of the group that pass
  // the card test, read on the printed card: a cost modifier changes the cost of a play, not a card in play.
  const presentWithHolds = (source: CardInstance, a: AttemptAbility) =>
    !a.presentWith || personnel.filter((c) => c.id !== source.id && downloadTakes(a.presentWith!, c.card)).length >= a.presentWith.count;
  const open = (source: CardInstance, a: AttemptAbility) =>
    spanHolds(spans, spanOfAttemptAbility(a)) &&
    missionPasses(a) &&
    presentWithHolds(source, a) &&
    // An examine is offered on the top dilemma alone, at 3.b (#2194, #2307).
    (!examineStepOf(a) || (examinesTopDilemma(a) && !!aboutToRevealEventOf(table))) &&
    (!a.cost || (costPayable(table, a.cost, source.id) && handCanDiscard(table, a.cost, source.id))) &&
    abilityUsable(log, table.turn, { kind: 'attemptAbility', id: source.id, index: a.index }, a.limit, faced);
  const offers: AttemptAbilityOffer[] = [];
  const offer = (card: CardInstance, ability: AttemptAbility, target: CardInstance) =>
    offers.push({ id: card.id, name: nameOf(card), ability, targetId: target.id, targetName: nameOf(target) });
  for (const card of personnel) {
    for (const ability of attemptAbilitiesOfTitle(nameOf(card))) {
      if (sourceOf(ability) !== 'self') continue;
      const replace = replaceStepOf(ability);
      if (replace) {
        // "Your Drone present" (#2085): each unstopped personnel of the group with the keyword, itself too.
        if (!replaceOptionsOf(table, replace).length || !open(card, ability)) continue;
        for (const target of personnel) if (hasKeywordOnTable(table, target.id, replace.keyword)) offer(card, ability, target);
        continue;
      }
      const step = modifyStepOf(ability);
      const target = step?.target === 'itsShip' ? group.ship : card;
      if (!target || !open(card, ability)) continue;
      offer(card, ability, target);
    }
  }
  for (const card of table.core) {
    if (!card.card) continue;
    for (const ability of attemptAbilitiesOfTitle(nameOf(card))) {
      if (sourceOf(ability) !== 'core' || !open(card, ability)) continue;
      for (const target of personnel) offer(card, ability, target);
    }
  }
  return offers;
}
