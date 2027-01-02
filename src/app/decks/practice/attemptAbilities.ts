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
// Since #2401 a row of source `hand` is an interrupt, offered from one card of its title in the hand at steps 3.h and
// 5.a of the attempt only, to the personnel its `who` names; its use plays it to the discard pile. A "When … is facing a
// dilemma" one (#2398) only while a dilemma is faced. Since #2517 an interrupt a `playFrom` row opens (`asIfInHandOf`)
// is offered as the same interrupt in the hand would be, and its use plays it from where it stands. A gain's values (#2398) are `gainOptionsOf`: a skill, or a copy of
// another personnel's skills, attributes or keywords.
//
// Since #2788 a `self` row may go to a chosen personnel present, one offer each, and a `group` row is offered from the
// attempting ship or an equipment of the group, to a chosen personnel of it.
//
// A `gain` row (#1958, #2331) needs the player's pick of a skill too: `gainSkillOptionsOf` lists the skills its target
// has on the table now, which the reducer checks the pick against. A `replace` row (#2085) is offered once per
// unstopped personnel of the group with its keyword, while the discard pile holds one to replace it with
// (`replaceOptionsOf`), the reducer's check of the player's pick.
//
// An `examine` row (#2194, #2307), of the top dilemma, is offered only at step 3.b of a bot attempt (`aboutToRevealEventOf`): before it
// the top card is not yet the one about to be revealed, and after the flip it is face up. One of the bottom dilemma
// (#2618) is offered while a dilemma is faced, and the bottom card is a face-down one below it. A row with `presentWith`
// needs that many other unstopped personnel of the group whose printed cards pass its card test (#2312).

import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf, rowCardTitleOf } from '../../../lib/cardTitle';
import { isCommanderOf } from '../../../lib/commander';
import { dilemmaRequiresSkill } from '../../../lib/dilemmaBot/pile/requiresSkill';
import {
  attemptAbilitiesOfTitle,
  changesText,
  examineStepOf,
  handExchangeOf,
  presentExchangeOf,
  examinesBottomDilemma,
  examinesTopDilemma,
  losesNamedFromAll,
  valuePickStepsOf,
  replaceStepOf,
  requirementModifyOf,
  requirementSubtractOf,
  requirementAttributesReplaceOf,
  requirementSkillReplaceOf,
  REQUIREMENT_ATTRIBUTES,
  type RequirementAttribute,
  selectionChangeStepOf,
  skillLevelsOf,
  sourceOf,
  windowOf,
  type AttemptAbility,
  type ChangeSelectionStep,
  type CopyFrom,
  type GainSource,
  type GainStep,
  type LoseOf,
  type ModifyRequirementSkillStep,
  type ModifyStep,
  type ValuePickStep,
  type ReplaceStep,
} from '../../../lib/attemptAbilities';
import { cardDefinitionOf, type Span } from '../../../lib/cards';
import {
  downloadTakes,
  exchangeAffiliationOf,
  type HandBeneathExchangeInstruction,
  type PresentExchangeInstruction,
} from '../../../lib/effectSteps';
import { dilemmaRequirementsOf } from '../../../lib/dilemmaRequirements';
import { cannotUseOnTable } from './game/select';
import {
  attributeOf,
  groupOf,
  keywordsOf,
  skillsGainedOf,
  timedLostSkillsOf,
  timedSkillLossOf,
  timedSkillsOf,
} from '../../../lib/modifiers';
import { PERSONNEL_QUANTITIES, type AmountQuantity, type PersonnelQuantity } from '../../../lib/modifiers/model';
import { isPersonnelOf, personnelAtAnotherMissionOf, personnelCandidateGroups } from './personnelChoice';
import { KEYWORDS, SKILLS, SPECIES } from '../../../lib/missionRequirements';
import { missions, personnel as viewPersonnel, skillsRequiredBy } from '../../../lib/tableView';
import { SKILL_INDEX } from '../../../lib/dilemmaBot/requirements';
import type { RecordEntry } from './game/record/entries';
import { abilityUsable } from './game/record/facts';
import { beneathMissionCards, costPayable, discardPileCards, skillLevelsOnTableOf } from './orders';
import { facedDilemmaOf, findInstanceAnywhere, type CardInstance, type TableState } from './tableReducer';
import { spanHolds, spansOf } from './timing';
import { asIfInHandOf } from './playFrom';
import { cardAboard, modifierCardOf, printedCostOf, tableReadOf, tableViewOf } from './tableView';
import { aboutToRevealEventOf } from './game/events/dilemmaRevealed';
import { examinableBottomDilemmaOf } from './game/examine';
import { faceSelectionChangesOf, pendingBotChoicesOf, pendingRandomSelectionOf, revealedPileAttemptOf } from './attempt';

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
export const modifyStepOf = (a: AttemptAbility): ModifyStep | undefined =>
  a.steps.find((s): s is ModifyStep => s.kind === 'modify' && 'target' in s);

/** Whether an ability's change goes to a personnel of the group the player chooses, one offer each. */
export const targetsChosenPersonnel = (a: AttemptAbility): boolean =>
  a.steps.some(
    (s) =>
      (s.kind === 'replace' && 'keyword' in s) ||
      (s.kind === 'exchange' && s.original.place.kind === 'commandedPersonnel') ||
      (((s.kind === 'modify' && 'target' in s) || s.kind === 'gain' || s.kind === 'lose') && s.target === 'chosenPersonnel') ||
      // "That [Bor] personnel and each [Bor] personnel present" (#2610): the offer chooses the personnel facing it.
      (s.kind === 'lose' && s.target === 'involved') ||
      (s.kind === 'changeSelection' && s.to === 'excludeChosen' && !s.each),
  );

/** Whether an ability changes each personnel it names (#2401), `involved`. */
export const targetsInvolved = (a: AttemptAbility): boolean =>
  a.steps.some((s) => s.kind === 'modify' && 'target' in s && s.target === 'involved');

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
 * The row of the personnel `c` with its keywords on the table (`keywordsOf`), for a count that reads them (#2838): "your
 * three Interlink personnel" counts one that gains "Interlink: Telepathy". A card of no away team or crew keeps its row.
 */
function withTableKeywords(table: TableState, c: CardInstance): CardInstance['card'] {
  const { view } = tableReadOf(table);
  const place = groupOf(view, c.id);
  return place && c.card
    ? {
        ...c.card,
        keywords: keywordsOf(view, place.card)
          .map((k) => `${k}.`)
          .join(' '),
      }
    : c.card;
}

/**
 * The cards of the discard pile a `replace` step (#2085) may put in the place of its target: each personnel with the
 * step's printed keyword, never one removed from the game. The reducer checks the player's pick against it.
 */
export const replaceOptionsOf = (table: TableState, step: ReplaceStep): CardInstance[] =>
  discardPileCards(table).filter((c) =>
    downloadTakes({ test: [{ types: ['personnel'], keywords: [step.keyword.toLowerCase()] }] }, c.card),
  );

/**
 * The personnel an `exchange` step (#2921) may bring in for its target: each the player commands at another mission, of
 * the step's affiliation (`personnelAtAnotherMissionOf`), or (#2980) each card of the hand or of the discard pile
 * (`discardPileCards`) that passes the step's test and, with `sameCost`, has the printed cost of `target`. The reducer
 * checks the player's pick against it.
 */
export function exchangeOptionsOf(table: TableState, step: PresentExchangeInstruction, target?: CardInstance): CardInstance[] {
  const place = step.replacement.place;
  if (place.kind === 'commandedPersonnel')
    return personnelAtAnotherMissionOf(table, exchangeAffiliationOf(step) ?? '').flatMap((g) => g.cards.map((c) => c.card));
  const sameCost = !!step.filter?.some((f) => f.kind === 'sameCost');
  return (place.kind === 'hand' ? table.hand : discardPileCards(table)).filter(
    (c) =>
      downloadTakes({ test: step.replacement.test ?? [] }, c.card) &&
      (!sameCost || (target !== undefined && printedCostOf(c) === printedCostOf(target))),
  );
}

/**
 * Whether the card `c` of the attempting group may be the original of an `exchange` step (#2921): of its affiliation,
 * or (#2980) of its test.
 */
export const exchangeTargetTakes = (step: PresentExchangeInstruction, c: CardInstance): boolean =>
  step.original.test ? downloadTakes({ test: step.original.test }, c.card) : isPersonnelOf(c, exchangeAffiliationOf(step) ?? '');

// The cards of the hand an ability's cost discards (#2980): Worf First Officer's "discard two cards from hand", which
// may not be the card of the hand his exchange brings in.
const handCostCountOf = (a: AttemptAbility): number =>
  (a.cost ?? []).reduce((n, st) => n + (st.kind === 'discard' && st.of.kind === 'fromHand' ? st.of.count : 0), 0);

/**
 * The cards an exchange of cards of the hand (#2921) may take: those beneath the player's mission of its title that pass
 * its test (`beneathMissionCards`). The reducer checks the player's pick against it.
 */
export const handExchangeOptionsOf = (table: TableState, step: HandBeneathExchangeInstruction): CardInstance[] =>
  beneathMissionCards(table, step.replacement.place.title).filter((c) => downloadTakes({ test: step.replacement.test ?? [] }, c.card));

export const isPersonnelCard = (c: CardInstance): boolean => !!c.card && String(c.card.type ?? '').toLowerCase() === 'personnel';

/**
 * The skills of a personnel on the table, lowercased: its printed ones, those the table gives it (`skillsGainedOf`,
 * #1836) and those an earlier use gave it (`timedSkillsOf`), without those it lost (`skillLevelsOnTableOf`).
 */
const skillTextOf = (table: TableState, card: CardInstance): string => skillLevelsOnTableOf(table, card.id).join(' ').toLowerCase();

const skillsIn = (text: string): string[] => SKILLS.filter((s) => new RegExp(`\\b${s.toLowerCase()}\\b`).test(text));

/** The skills the personnel `id` in play has on the table now (#2865), each once, in `SKILLS` order; none once it is gone. */
export function skillsNowOf(table: TableState, id: string | undefined): string[] {
  const card = id === undefined ? undefined : findInstanceAnywhere(table, id)?.instance;
  return card ? skillsIn(skillTextOf(table, card)) : [];
}

/**
 * The skills the mission the card `id` is at requires now (#3073), in its away team or aboard a ship there; none in the
 * core, or once the card is out of play.
 */
export function skillsOfItsMissionOf(table: TableState, id: string | undefined): string[] {
  const at = table.missions.findIndex(
    (s) => s.awayTeam.some((c) => c.id === id) || s.ships.some((ship) => ship.id === id || (ship.crew ?? []).some((c) => c.id === id)),
  );
  return at < 0 ? [] : skillsRequiredBy(tableViewOf(table).missions[at]);
}

/**
 * The skills a `gain` step may give the personnel `targetId` of the attempting group (#1958, #2401), each once, in
 * `SKILLS` order. For `skillItHas`, the skills it has on the table now: "a skill he or she already has", so a skill it
 * lacks is never offered. For `skillOfPersonnel`, the skills of the personnel it may take one from (`skillSourcesOf`).
 * Empty for a card that is not an unstopped personnel of the group. The reducer checks the player's pick against it.
 */
export function gainSkillOptionsOf(
  table: TableState,
  targetId: string,
  of: Extract<GainStep['of'], { kind: 'skillItHas' | 'skillOfPersonnel' }> = { kind: 'skillItHas' },
): string[] {
  const card = attemptingGroupOf(table)?.cards.find((c) => c.id === targetId);
  if (!card?.card || card.stopped || !isPersonnelCard(card)) return [];
  if (of.kind === 'skillItHas') return skillsIn(skillTextOf(table, card));
  // The personnel it takes one from are those a copy's source of the same `where` reads (`gainSourceCards`, #2398).
  const sources = gainSourceCards(
    table,
    of.where === 'atMission' && of.aboardShip
      ? { kind: 'atMission', test: of.test, text: '', aboardShip: true }
      : { kind: of.where, test: of.test, text: '' },
    targetId,
    [],
  );
  return skillsIn(sources.map(({ card: c }) => skillTextOf(table, c)).join(' '));
}

/**
 * The keys of the values the gain step `at` (the first by default) of an offer's ability may give its target (a skill's
 * key is its name); none for no gain.
 */
export const gainOptionsOfOffer = (table: TableState, o: AttemptAbilityOffer, at = 0): string[] => {
  const step = valuePickStepsOf(o.ability).filter((st) => gainStepActive(table, st))[at];
  return step ? gainOptionsOf(table, step, o.targetId).map((g) => g.key) : [];
};

/**
 * The personnel of the attempting group an `involved` change goes to (#2401): each unstopped one that passes the
 * ability's `who`, "each of your [AU][Pa] personnel", "each of your Guls and Legates involved". A stopped personnel no
 * longer attempts, so it is not involved. "Each of your other [Baj] personnel" (#2970, `another`) leaves out `sourceId`,
 * the ability's own card.
 */
export function involvedOf(table: TableState, a: AttemptAbility, sourceId: string): CardInstance[] {
  const cards = attemptingGroupOf(table)?.cards ?? [];
  const another = !!modifyStepOf(a)?.another;
  return cards.filter(
    (c) => !c.stopped && isPersonnelCard(c) && !(another && c.id === sourceId) && (!a.who || downloadTakes({ test: a.who }, c.card)),
  );
}

/**
 * One value a gain step may give its target (#2398): the words of its pick, and the change it sets (`TimedChange`):
 * the numbers added, the skills (once per level) and the keywords. `from` names the personnel it copies, if any.
 */
export interface GainOption {
  key: string;
  text: string;
  changes: Partial<Record<AmountQuantity, number>>;
  skills: string[];
  keywords: string[];
  from?: string;
  /** The skills and keywords a lose of a named value takes away (#2610): every level of each; absent: none. */
  lostSkills?: string[];
  lostKeywords?: string[];
  /** The skills a lose of one level takes one level of (#2977), as `TimedChange.reducedSkills`; absent: none. */
  reducedSkills?: string[];
  /** The species a `species` value makes the target become (#2945), replacing its own; absent: none. */
  species?: string;
}

/** Each species of the card data once (#2945), a compound species ("Alien/Human") split into its parts, sorted. */
const SPECIES_NAMES = [...new Set(SPECIES.flatMap((k) => k.split('/').map((x) => x.trim())))].filter(Boolean).sort();

const QUANTITY_NAME: Record<PersonnelQuantity, string> = { integrity: 'Integrity', cunning: 'Cunning', strength: 'Strength' };

/** The printed keywords of a card row (#2398), lowercased, as the keyword readers write them. */
const printedKeywordsOf = (c: CardInstance): string[] =>
  String(c.card?.keywords ?? '')
    .split('.')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

/**
 * The cards a `GainSource` reads (#2398), each with whether it is in play, never the target and never a stopped card.
 * `costIds` are the cards the use's cost took, for `costCard`; none before the cost is paid.
 */
function gainSourceCards(
  table: TableState,
  of: GainSource,
  targetId: string,
  costIds: readonly string[],
  sourceId?: string,
): { card: CardInstance; inPlay: boolean }[] {
  // "One of your stopped [Fed] personnel" (#2598, `stopped`): a stopped one only, else an unstopped one only.
  const stopped = of.kind === 'atMission' && of.stopped === true;
  const passes = (c: CardInstance) =>
    c.id !== targetId && isPersonnelCard(c) && !!c.stopped === stopped && ('test' in of ? downloadTakes({ test: of.test }, c.card) : true);
  if (of.kind === 'discardPile')
    return discardPileCards(table)
      .filter(passes)
      .map((card) => ({ card, inPlay: false }));
  if (of.kind === 'captive') return table.brig.filter(passes).map((card) => ({ card, inPlay: false }));
  // The cost's cards where it left them (#2665): the discard pile for a discard or a removal, the hand for a reveal ("after
  // you reveal a card, it returns to the location it was revealed from", Glossary › reveal, p. 19); none is in play.
  if (of.kind === 'costCard')
    return [...table.discard, ...table.hand]
      .filter((c) => costIds.includes(c.id) && isPersonnelCard(c))
      .map((card) => ({ card, inPlay: false }));
  // "Each personnel on this event" (#2563): the personnel placed on the ability's own card, read on the printed card.
  if (of.kind === 'onThisCard') {
    const host = sourceId !== undefined ? findInstanceAnywhere(table, sourceId)?.instance : undefined;
    return (host?.placedOn ?? []).filter(isPersonnelCard).map((card) => ({ card, inPlay: false }));
  }
  const slot = table.attempt ? table.missions[table.attempt.missionIndex] : undefined;
  const cards =
    of.kind === 'present'
      ? (attemptingGroupOf(table)?.cards ?? [])
      : of.kind === 'atMission'
        ? slot
          ? [...(of.aboardShip ? [] : slot.awayTeam), ...slot.ships.flatMap((sh) => sh.crew ?? [])]
          : []
        : of.kind === 'commanded' && of.on === 'headquartersInOtherQuadrant'
          ? [...headquartersInOtherQuadrant(table)].flatMap((i) => {
              const m = table.missions[i];
              return m ? [...m.awayTeam, ...m.ships.flatMap((sh) => sh.crew ?? [])] : [];
            })
          : personnelCandidateGroups(table).flatMap((g) => g.cards.map((c) => c.card));
  return cards.filter(passes).map((card) => ({ card, inPlay: true }));
}

/**
 * The slots of the player's headquarters missions whose quadrant is not the attempted mission's (#2598): "on a [HQ]
 * mission in a different quadrant".
 */
function headquartersInOtherQuadrant(table: TableState): Set<number> {
  const all = tableViewOf(table).missions;
  const here = all.find((m) => m.index === table.attempt?.missionIndex)?.quadrant;
  return new Set(all.filter((m) => m.type === 'h' && m.quadrant !== here).map((m) => m.index));
}

/**
 * The characteristics of a source personnel (#2398): a card in play as the table reads it, its printed values with the
 * changes in force and the skills and keywords it gained ("a skill that one of your personnel has"); a card out of
 * play by its printed card alone, "all skills and attributes on a [Kli] personnel in your discard pile".
 */
function characteristicsOf(
  table: TableState,
  card: CardInstance,
  inPlay: boolean,
): { attributes: Record<PersonnelQuantity, number>; skills: string[]; keywords: string[] } {
  const printed = skillLevelsOf(card.card?.skills);
  if (!inPlay) {
    const attributes = Object.fromEntries(PERSONNEL_QUANTITIES.map((q) => [q, Number(card.card?.[q]) || 0])) as Record<
      PersonnelQuantity,
      number
    >;
    return { attributes, skills: printed, keywords: printedKeywordsOf(card) };
  }
  const { view } = tableReadOf(table);
  const target = modifierCardOf(card);
  const attributes = Object.fromEntries(PERSONNEL_QUANTITIES.map((q) => [q, attributeOf(view, target, q)])) as Record<
    PersonnelQuantity,
    number
  >;
  const place = groupOf(view, card.id);
  return {
    attributes,
    skills: skillLevelsOnTableOf(table, card.id),
    keywords: place ? keywordsOf(view, place.card) : printedKeywordsOf(card),
  };
}

/** The options of one source of a copy (#2398): one per source card for `all`, one per skill or attribute for `one`. */
function copyOptionsOf(
  table: TableState,
  from: CopyFrom,
  targetId: string,
  costIds: readonly string[] | undefined,
  sourceId?: string,
): GainOption[] {
  // Before the cost is paid, a copy of the cost's card is one option, which the use reads once the cost took it.
  if (from.of.kind === 'costCard' && costIds === undefined) {
    return [{ key: 'cost', text: `gains the ${copyWords(from)} of ${from.of.text}`, changes: {}, skills: [], keywords: [] }];
  }
  // A copy of the personnel on the ability's card (#2563) is read after the cost, which may place one there: before the
  // payment it is one option, `ON_THIS_CARD`, and the player picks the skills once the cost is paid (`deferredGain`).
  if (from.of.kind === 'onThisCard' && costIds === undefined) {
    return [{ key: ON_THIS_CARD, text: `gains ${copyWords(from)} from ${from.of.text}`, changes: {}, skills: [], keywords: [] }];
  }
  const take = from.take;
  if ('each' in take) {
    // One skill of each source, one option per combination, its key the skills joined in the order of the sources; with
    // no source, one option that gains nothing (Vulcan Mindmeld with no personnel on it still gains Telepathy).
    const sources = gainSourceCards(table, from.of, targetId, costIds ?? [], sourceId).map(({ card, inPlay }) => ({
      name: nameOf(card),
      skills: [...new Set(characteristicsOf(table, card, inPlay).skills)],
    }));
    let combos: { skills: string[]; from: string[] }[] = [{ skills: [], from: [] }];
    for (const source of sources) {
      if (!source.skills.length) continue;
      combos = combos.flatMap((c) => source.skills.map((k) => ({ skills: [...c.skills, k], from: [...c.from, source.name] })));
    }
    return combos.map((c) => ({
      key: c.skills.join(EACH_SEPARATOR),
      text: c.skills.length ? `gains ${c.skills.map((k, i) => `${k} (${c.from[i]})`).join(', ')}` : 'gains no skill',
      changes: {},
      skills: c.skills,
      keywords: [],
      ...(c.from.length ? { from: c.from.join(', ') } : {}),
    }));
  }
  return gainSourceCards(table, from.of, targetId, costIds ?? [], sourceId).flatMap(({ card, inPlay }): GainOption[] => {
    const name = nameOf(card);
    const has = characteristicsOf(table, card, inPlay);
    const take = from.take;
    if ('all' in take) {
      const changes = take.all.includes('attributes') ? { ...has.attributes } : {};
      const key = from.of.kind === 'costCard' ? 'cost' : card.id;
      return [
        {
          key,
          text: `gains the ${copyWords(from)} of ${name}`,
          changes,
          skills: take.all.includes('skills') ? has.skills : [],
          keywords: take.all.includes('keywords') ? has.keywords : [],
          from: name,
        },
      ];
    }
    // "Replace his Integrity with the Integrity of …" (#2984): the source's attribute minus the target's printed one, so
    // the target's other changes stay on top of the replaced value (Glossary › modifications, 2, p. 18).
    if ('replace' in take) {
      const q = take.replace;
      const printed = Number(findInstanceAnywhere(table, targetId)?.instance.card?.[q]) || 0;
      // An earlier replace by the same card still counts on the table, so the new one takes its place, not its sum.
      const earlier = (tableReadOf(table).view.timed ?? [])
        .filter((t) => t.targetId === targetId && t.sourceId === (sourceId ?? targetId))
        .reduce((sum, t) => sum + (t.changes[q] ?? 0), 0);
      const own = printed + earlier;
      return [
        {
          key: card.id,
          text: `${QUANTITY_NAME[q]} ${has.attributes[q]} (${name})`,
          changes: { [q]: has.attributes[q] - own },
          skills: [],
          keywords: [],
          from: name,
        },
      ];
    }
    // "Two different skills on a personnel present" (#2985): each set of `count` different skills of the one source.
    if ('different' in take) {
      const sets = (left: string[], n: number): string[][] =>
        n === 0 ? [[]] : left.flatMap((k, i) => sets(left.slice(i + 1), n - 1).map((rest) => [k, ...rest]));
      return sets([...new Set(has.skills)], take.count).map((skills) => ({
        key: skills.join(EACH_SEPARATOR),
        text: `gains ${skills.join(', ')} (${name})`,
        changes: {},
        skills,
        keywords: [],
        from: name,
      }));
    }
    if ('one' in take && take.one === 'attribute') {
      return PERSONNEL_QUANTITIES.map((q) => ({
        key: `${card.id}:${q}`,
        text: `${QUANTITY_NAME[q]} +${has.attributes[q]} (${name})`,
        changes: { [q]: has.attributes[q] },
        skills: [],
        keywords: [],
        from: name,
      }));
    }
    return [...new Set(has.skills)].map((skill) => ({
      key: `skill:${skill}`,
      text: `gains ${skill} (${name})`,
      changes: {},
      skills: [skill],
      keywords: [],
      from: name,
    }));
  });
}

/** The key of a copy of the personnel on the ability's card before the cost is paid (#2563). */
export const ON_THIS_CARD = 'onThisCard';

/** The separator of the skills of an `each` copy's key (#2563), "Diplomacy + Law". */
export const EACH_SEPARATOR = ' + ';

/**
 * Whether a gain step's value is read only once the use's cost is paid (#2563): a copy of the personnel on the ability's
 * card, which the cost may place there; or (#2665) one skill or attribute of the cost's card, Discreet Inquiry's "one of
 * the revealed personnel's skills", whose options are the card the cost took. The player picks it after the cost, and
 * the reducer checks it on the paid table.
 */
export const deferredGain = (step: ValuePickStep): boolean =>
  step.kind === 'gain' &&
  step.of.kind === 'copy' &&
  step.of.from.some((f) => f.of.kind === 'onThisCard' || (f.of.kind === 'costCard' && !('all' in f.take)));

/** What the player reads on the button of a gain option (#2665): its skills, or its words when it gives none. */
export const gainOptionLabel = (o: GainOption): string => (o.skills.length ? o.skills.join(EACH_SEPARATOR) : o.text);

/** The task of a gain picked after the cost (`deferredGain`): of the personnel on the card, or of the cost's card (#2665). */
export function deferredGainPrompt(step: ValuePickStep, name: string, targetName: string): string {
  const from = step.kind === 'gain' && step.of.kind === 'copy' ? step.of.from.find((f) => f.of.kind === 'costCard') : undefined;
  return from?.of.kind === 'costCard'
    ? `Choose a skill of ${from.of.text} for ${targetName}`
    : `Choose a skill of each personnel on ${name} for ${targetName}`;
}

/** The words of what a copy takes (#2398): "skills and attributes", "skills, attributes and keywords". */
function copyWords(from: CopyFrom): string {
  const take = from.take;
  if ('each' in take) return 'a skill';
  if ('replace' in take) return QUANTITY_NAME[take.replace];
  if ('different' in take) return `${take.count} different skills`;
  if (!('all' in take)) return take.one;
  const parts = take.all;
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
}

/**
 * The values a gain step may give the personnel `targetId` (#2331, #2398), each once by its `key`, the reducer's check
 * of the player's pick: `skillItHas`, a skill it has (`gainSkillOptionsOf`); `skill`, any skill of `SKILLS` but the
 * excluded; `copy`, the options of each of its sources in order, a skill gained from two sources once. Empty while the
 * step's `condition` does not hold: the step then gains nothing and asks for no pick. `costIds` are the cards the use's
 * cost took, for a copy of the cost's card; absent before the payment.
 */
export function gainOptionsOf(
  table: TableState,
  step: ValuePickStep,
  targetId: string,
  costIds?: readonly string[],
  sourceId?: string,
): GainOption[] {
  if (step.kind === 'lose') return loseOptionsOf(table, step.of, targetId, step.oneLevel);
  if (!gainStepActive(table, step)) return [];
  return valueOptionsOf(table, step.of, targetId, costIds, sourceId);
}

/**
 * The values a lose of a named value may take from the personnel `targetId` (#2610), each once by its `key`: `skill`,
 * any skill of `SKILLS` but the excluded; `skillItHas`, a skill it has on the table now (`gainSkillOptionsOf`);
 * `keyword`, any keyword of `KEYWORDS`; `oneOf`, the options of each in one pick. A skill's key is its name, a
 * keyword's its name and " (keyword)", so a skill and a keyword of the same word stay apart, and the pick reads either. The values that an unstopped
 * personnel of the attempting group has, as the table reads it, come first, then the others, each list in its order.
 */
function loseOptionsOf(table: TableState, of: LoseOf, targetId: string, oneLevel?: true): GainOption[] {
  const group = (attemptingGroupOf(table)?.cards ?? []).filter((c) => !c.stopped && isPersonnelCard(c));
  const heldSkills = new Set(skillsIn(group.map((c) => skillTextOf(table, c)).join(' ')));
  const { view } = tableReadOf(table);
  const heldKeywords = new Set(
    group.flatMap((c) => {
      const place = groupOf(view, c.id);
      return place ? keywordsOf(view, place.card) : printedKeywordsOf(c);
    }),
  );
  // A lose of one level (#2977) takes one level of the skill, the others stay.
  const skill = (k: string): GainOption => ({
    key: k,
    text: `loses ${k}`,
    changes: {},
    skills: [],
    keywords: [],
    ...(oneLevel ? { reducedSkills: [k] } : { lostSkills: [k] }),
  });
  const keyword = (k: string): GainOption => ({
    key: `${k} (keyword)`,
    text: `loses ${k} (keyword)`,
    changes: {},
    skills: [],
    keywords: [],
    lostKeywords: [k.toLowerCase()],
  });
  const held = (o: GainOption) =>
    [...(o.lostSkills ?? []), ...(o.reducedSkills ?? [])].some((k) => heldSkills.has(k)) ||
    (o.lostKeywords ?? []).some((k) => heldKeywords.has(k));
  const all = (v: LoseOf): GainOption[] =>
    v.kind === 'skill'
      ? SKILLS.filter((k) => !v.exclude.includes(k)).map(skill)
      : v.kind === 'skillItHas'
        ? gainSkillOptionsOf(table, targetId).map(skill)
        : v.kind === 'keyword'
          ? KEYWORDS.map(keyword)
          : v.of.flatMap(all);
  const seen = new Set<string>();
  const options = all(of).filter((o) => !seen.has(o.key) && !!seen.add(o.key));
  return [...options.filter(held), ...options.filter((o) => !held(o))];
}

/**
 * The options of one value of a gain (#2398, #2399), each once by its `key`. `everySkillItHas` is one option, each skill
 * the target has on the table once, and none when it has no skill; `attributes` one option, its numbers; `oneOf` the
 * options of each of its values in turn, "choose one".
 */
function valueOptionsOf(
  table: TableState,
  of: GainStep['of'],
  targetId: string,
  costIds?: readonly string[],
  sourceId?: string,
): GainOption[] {
  const skill = (s: string): GainOption => ({ key: s, text: `gains ${s}`, changes: {}, skills: [s], keywords: [] });
  // "Gain Telepathy" (#2563): the one skill the card names, with no pick; "gains 2 Geology" (#2598) two levels of it.
  if (of.kind === 'namedSkill') {
    const level = of.level ?? 1;
    if (level === 1) return [skill(of.skill)];
    return [{ key: of.skill, text: `gains ${level} ${of.skill}`, changes: {}, skills: Array<string>(level).fill(of.skill), keywords: [] }];
  }
  if (of.kind === 'skillItHas' || of.kind === 'skillOfPersonnel') return gainSkillOptionsOf(table, targetId, of).map(skill);
  // "Become a species of your choice" (#2945): one species of the card data, each part of a compound one on its own.
  if (of.kind === 'species') {
    return SPECIES_NAMES.map((k): GainOption => ({ key: k, text: `becomes ${k}`, changes: {}, skills: [], keywords: [], species: k }));
  }
  if (of.kind === 'skill') {
    // "Name a skill that none of your personnel facing that dilemma has" (#2399): the unstopped attempting personnel.
    const held = of.noneFacingHas
      ? new Set(
          skillsIn(
            (attemptingGroupOf(table)?.cards ?? [])
              .filter((c) => !c.stopped && isPersonnelCard(c))
              .map((c) => skillTextOf(table, c))
              .join(' '),
          ),
        )
      : new Set<string>();
    // "That he does not already have" (#3016): the skills the target has on the table now.
    if (of.notTargetHas) skillsNowOf(table, targetId).forEach((s) => held.add(s));
    return SKILLS.filter((s) => !of.exclude.includes(s) && !held.has(s)).map(skill);
  }
  // "A skill required by your completed mission" (#2564): the skills the requirements of a completed mission name.
  if (of.kind === 'skillRequiredByCompletedMission') {
    const words = new Set(
      tableViewOf(table)
        .missions.filter((m) => m.completed)
        .flatMap((m) => m.requirements.toLowerCase().split(/[^a-z]+/)),
    );
    return SKILLS.filter((k) => words.has(k.toLowerCase())).map(skill);
  }
  // "A skill required by this mission" (#2985): the skills the attempted mission's requirements name, as the table reads
  // them; with `all`, every one of them at its level in one option, with no pick.
  if (of.kind === 'skillRequiredByAttemptedMission') {
    const attempted = tableViewOf(table).missions.find((m) => m.index === table.attempt?.missionIndex);
    const levels = skillLevelsOf(attempted?.requirements);
    if (!of.all) return [...new Set(levels)].map(skill);
    return levels.length ? [{ key: 'all', text: `gains ${levels.join(', ')}`, changes: {}, skills: levels, keywords: [] }] : [];
  }
  // "Gain a skill required by that dilemma" (#2983): the skills the faced dilemma's requirements name.
  if (of.kind === 'skillRequiredByFacedDilemma') return requirementSkillOptionsOf(table).map(skill);
  // "Choose a dilemma an opponent owns that has been removed from the game" (#2600): each removed dilemma of the bot's,
  // one option per skill its requirements name and one of its cost added to each attribute, named after it.
  if (of.kind === 'removedDilemma') {
    return removedBotDilemmasOf(table).flatMap((d) => {
      const name = nameOf(d);
      const runs = dilemmaRequirementsOf(d.card);
      const named = new Set(skillsIn((runs ? runs.join(' ') : '').toLowerCase()));
      const cost = Number(d.card?.cost) || 0;
      const changes = { integrity: cost, cunning: cost, strength: cost };
      return [
        ...SKILLS.filter((k) => named.has(k)).map((k): GainOption => ({
          key: `${d.id}:${k}`,
          text: `gains ${k} (${name})`,
          changes: {},
          skills: [k],
          keywords: [],
          from: name,
        })),
        ...(cost > 0
          ? [{ key: `${d.id}:attributes`, text: `is ${changesText(changes)} (${name})`, changes, skills: [], keywords: [], from: name }]
          : []),
      ];
    });
  }
  if (of.kind === 'everySkillItHas') {
    const has = gainSkillOptionsOf(table, targetId);
    return has.length ? [{ key: 'every', text: `gains ${has.join(', ')}`, changes: {}, skills: has, keywords: [] }] : [];
  }
  // "Add that personnel's Strength to his or her Cunning" (#2984): its Strength on the table now, as the table reads it.
  if (of.kind === 'addAttribute') {
    const card = attemptingGroupOf(table)?.cards.find((c) => c.id === targetId);
    if (!card?.card || !isPersonnelCard(card)) return [];
    const n = characteristicsOf(table, card, true).attributes[of.attribute];
    const changes = { [of.to]: n };
    return [{ key: of.to, text: `is ${changesText(changes)} (its ${QUANTITY_NAME[of.attribute]})`, changes, skills: [], keywords: [] }];
  }
  if (of.kind === 'attributes') {
    const changes = { ...of.changes };
    return [{ key: 'attributes', text: `is ${changesText(changes)}`, changes, skills: [], keywords: [] }];
  }
  const seen = new Set<string>();
  const options =
    of.kind === 'oneOf'
      ? of.of.flatMap((v) => valueOptionsOf(table, v, targetId, costIds, sourceId))
      : of.from.flatMap((from) => copyOptionsOf(table, from, targetId, costIds, sourceId));
  return options.filter((o) => !seen.has(o.key) && !!seen.add(o.key));
}

/**
 * The dilemmas an opponent owns that have been removed from the game (#2600): in a bot game, the dilemmas the table keeps
 * in the discard pile flagged `removedFromGame`, every dilemma there being the bot's. None in a game by hand.
 */
export const removedBotDilemmasOf = (table: TableState): CardInstance[] =>
  table.opponent === 'bot' ? table.discard.filter((c) => c.removedFromGame && String(c.card?.type ?? '').toLowerCase() === 'dilemma') : [];

/** Whether a gain step gains at all on this table (#2398): its `condition` holds, or it has none. */
export const gainStepActive = (table: TableState, step: ValuePickStep): boolean =>
  step.kind === 'lose' || !step.condition || step.condition.holds(tableViewOf(table));

/**
 * Whether each gain step of an ability that gains on this table has a value to give the target (#2398): Security
 * Drills' target a skill, The Promise's a [Kli] personnel in the discard pile. An ability with no gain passes.
 */
export const gainPickable = (table: TableState, a: AttemptAbility, targetId: string): boolean =>
  valuePickStepsOf(a).every((step) => !gainStepActive(table, step) || gainOptionsOf(table, step, targetId).length > 0);

/**
 * The skills of the faced dilemma's requirements a requirement replace may pick (#2400), each once, in `SKILLS` order:
 * those its requirements name, the bold runs of its game text (`dilemmaRequirementsOf`; its game text when the card
 * data has none, as `textRequiresSkill` reads it), as the earlier replaces of this dilemma left them, "any one skill in
 * that dilemma's requirements". None with no faced dilemma. The reducer checks the player's pick against it.
 */
export function requirementSkillOptionsOf(table: TableState): string[] {
  const faced = facedDilemmaOf(table);
  if (!faced?.card) return [];
  const runs = dilemmaRequirementsOf(faced.card);
  const named = new Set(skillsIn((runs ? runs.join(' ') : String(faced.card.gametext ?? '')).toLowerCase()));
  for (const t of table.attempt?.timed ?? []) {
    if (t.targetId !== faced.id || !t.requirement || !('skill' in t.requirement)) continue;
    named.delete(t.requirement.skill);
    named.add(t.requirement.with);
  }
  return SKILLS.filter((k) => named.has(k));
}

/**
 * The levels of each skill the faced dilemma's requirements name (#2977), the most any one branch names ("2 Medical" is
 * 2, "Medical" 1), as the earlier changes of this dilemma left them: in each branch that names its skill, a replace takes
 * every level of it and adds its own, and a subtraction takes one level, as `changedRequirements` changes them for the
 * bot's play. The branches are the bold runs, each split at its "or"s. None with no faced dilemma.
 */
export function requirementSkillLevelsOf(table: TableState): Map<string, number> {
  const levels = new Map<string, number>();
  const faced = facedDilemmaOf(table);
  if (!faced?.card) return levels;
  const runs = dilemmaRequirementsOf(faced.card) ?? [String(faced.card.gametext ?? '').toLowerCase()];
  const branches = runs
    .flatMap((run) => run.split(/\bor\b/))
    .map((text) => {
      const named = new Map<string, number>();
      for (const k of SKILLS)
        for (const m of text.matchAll(new RegExp(`(?:\\b(\\d+) )?\\b${k.toLowerCase()}\\b`, 'g')))
          named.set(k, Math.max(named.get(k) ?? 0, Number(m[1] ?? 1)));
      return named;
    });
  for (const t of table.attempt?.timed ?? []) {
    const r = t.targetId === faced.id ? t.requirement : undefined;
    if (!r) continue;
    for (const named of branches) {
      if ('skill' in r && named.has(r.skill)) {
        named.delete(r.skill);
        named.set(r.with, (named.get(r.with) ?? 0) + r.level);
      } else if ('subtract' in r && named.has(r.subtract)) {
        const left = named.get(r.subtract)! - 1;
        if (left > 0) named.set(r.subtract, left);
        else named.delete(r.subtract);
      }
    }
  }
  for (const named of branches) for (const [k, n] of named) levels.set(k, Math.max(levels.get(k) ?? 0, n));
  return levels;
}

/** The skills a subtraction of a requirement level (#2977) may pick, in `SKILLS` order: those named at `atLeast` or more. */
export const requirementSubtractOptionsOf = (table: TableState, step: ModifyRequirementSkillStep): string[] => {
  const levels = requirementSkillLevelsOf(table);
  return SKILLS.filter((k) => (levels.get(k) ?? 0) >= step.atLeast);
};

/**
 * The attributes the faced dilemma's requirements total (#2609), in `REQUIREMENT_ATTRIBUTES` order: those its bold runs
 * name (its game text when the card data has none), as the earlier attribute replaces of this dilemma left them. None
 * with no faced dilemma.
 */
export function requirementAttributesOf(table: TableState): RequirementAttribute[] {
  const faced = facedDilemmaOf(table);
  if (!faced?.card) return [];
  const runs = dilemmaRequirementsOf(faced.card);
  const text = (runs ? runs.join(' ') : String(faced.card.gametext ?? '')).toLowerCase();
  const named = new Set(REQUIREMENT_ATTRIBUTES.filter((a) => new RegExp(`\\b${a.toLowerCase()}\\b`).test(text)));
  for (const t of table.attempt?.timed ?? []) {
    if (t.targetId !== faced.id || !t.requirement || !('attributes' in t.requirement)) continue;
    const { attributes, with: by } = t.requirement;
    if (!attributes.some((a) => named.has(a as RequirementAttribute))) continue;
    for (const a of attributes) named.delete(a as RequirementAttribute);
    named.add(by as RequirementAttribute);
  }
  return REQUIREMENT_ATTRIBUTES.filter((a) => named.has(a));
}

/**
 * Whether an ability's requirement replace (#2400), if any, has something of the faced dilemma's requirements to change:
 * a skill to pick, or (#2609) an attribute requirement on one of the attributes it replaces.
 */
export function requirementPickable(table: TableState, a: AttemptAbility): boolean {
  // A change of each attribute requirement (#2919, Sinaren) needs one in the faced dilemma's requirements.
  const modify = requirementModifyOf(a);
  if (modify) return requirementAttributesOf(table).some((x) => modify.of.attributes.includes(x));
  const attributes = requirementAttributesReplaceOf(a);
  if (attributes) return requirementAttributesOf(table).some((x) => attributes.of.attributes.includes(x));
  // A subtraction of a level (#2977) needs a skill named at enough levels.
  const subtract = requirementSubtractOf(a);
  if (subtract) return requirementSubtractOptionsOf(table, subtract).length > 0;
  return !requirementSkillReplaceOf(a) || requirementSkillOptionsOf(table).length > 0;
}

/**
 * The "While ... facing a dilemma" offers of the table (#2070), as the revealed dilemma shows them: a `gain` one
 * only when its target has a value to gain (`gainPickable`), a requirement replace (#2400) only when the dilemma's
 * requirements name a skill. A Resolve stops at a moment between a dilemma's actions where one exists.
 */
export function facingDilemmaOffersOf(state: { table: TableState; log: RecordEntry[] }): AttemptAbilityOffer[] {
  return attemptAbilitiesOf(state).filter(
    (o) =>
      windowOf(o.ability) === 'facingDilemma' &&
      gainPickable(state.table, o.ability, o.targetId) &&
      requirementPickable(state.table, o.ability),
  );
}

/**
 * Whether a change of who makes the faced dilemma's selections may be used now: null when it may not, else the card ids
 * its cost reveals (none for a step with no `reveal`). Overrun's (#2528) before the dilemma's first action, so no
 * selection it already made changes mode. Rousing Reminiscence's (#2524), "When a dilemma your Dissident with 2
 * Leadership is facing requires an opponent to choose any number of your personnel, you may reveal three Dissidents
 * among the eligible personnel": while one of the unstopped personnel facing it passes `facedBy` and the dilemma has a
 * choice of the opponent still to make whose pool holds the personnel `reveal` names (`pendingBotChoicesOf`), the first
 * of them in the pool's order; its kept roll keeps every pick of the dilemma's own selects (`withShuffleOrders`). In a
 * game by hand the player makes every selection, the opponent's too, and the personnel facing the dilemma stand for the
 * pool: the use is offered and logged with no effect on any model.
 */
export function selectionChangeRevealOf(table: TableState, step: ChangeSelectionStep): string[] | null {
  const facing = (attemptingGroupOf(table)?.cards ?? []).filter((c) => !c.stopped && isPersonnelCard(c));
  // Lying in Wait's (#2690), "When a personnel is about to be randomly selected by a dilemma": before the dilemma's
  // first action, while its play has a random selection still to make (`pendingRandomSelectionOf`). With Overrun's change
  // on it no selection of it is random any more. In a game by hand it is offered and logged with no effect on any model.
  if (step.to === 'excludeThenBotChooses') {
    const dilemma = facedDilemmaOf(table);
    if (!dilemma || faceSelectionChangesOf(table, dilemma.id).includes('randomIsPlayerChoice')) return null;
    if (table.attempt?.botSpend === undefined) return [];
    return pendingRandomSelectionOf(table) ? [] : null;
  }
  if (step.to === 'randomIsPlayerChoice' || step.to === 'excludeChosen') {
    const snapshot = table.attempt?.revealSnapshot;
    return snapshot?.dilemmaId === facedDilemmaOf(table)?.id && snapshot?.applied?.length ? null : [];
  }
  const { facedBy, reveal } = step;
  if (facedBy) {
    const skill = SKILL_INDEX[facedBy.skill.toLowerCase()];
    const levels = new Map(viewPersonnel(tableViewOf(table), { unstopped: true }).map((p) => [p.id, p.skills[skill] ?? 0]));
    if (!facing.some((c) => (levels.get(c.id) ?? 0) >= facedBy.level && hasKeywordOnTable(table, c.id, facedBy.keyword))) return null;
  }
  const pools = table.attempt?.botSpend !== undefined ? pendingBotChoicesOf(table).map((c) => c.pool) : [facing.map((c) => c.id)];
  for (const pool of pools) {
    if (!reveal) return [];
    const shown = pool.filter((id) => hasKeywordOnTable(table, id, reveal.keyword));
    if (shown.length >= reveal.count) return shown.slice(0, reveal.count);
  }
  return null;
}

/**
 * Whether the faced dilemma requires a skill (#2981), as a "does not require a skill" event reads it
 * (`dilemmaRequiresSkill`): one that cannot be read against the attempt does. Undefined with no faced dilemma.
 */
export function facedDilemmaRequiresSkillOf(table: TableState): boolean | undefined {
  const dilemma = facedDilemmaOf(table);
  if (!dilemma) return undefined;
  const read = revealedPileAttemptOf(table);
  return !read || dilemmaRequiresSkill(dilemma.card, read);
}

/**
 * The personnel one use of an `excludeChosen` row with `each` leaves out of the faced dilemma's random selections
 * (#2981), by id, in the group's order: each unstopped personnel of the attempting group that the row names (`who`),
 * the card itself too with `each.card`, only the Commanders of the attempting ship with `each.commanderOfShip`, and
 * none that is left out already. "Each corresponding Commander present aboard his or her ship": a personnel aboard a
 * ship is present with the others aboard it (Other Important Rules › Present, p. 13), so the attempting crew is.
 */
export function excludedGroupOf(table: TableState, sourceId: string, a: AttemptAbility): string[] {
  const each = selectionChangeStepOf(a)?.each;
  const group = attemptingGroupOf(table);
  const dilemma = facedDilemmaOf(table);
  if (!each || !group || !dilemma) return [];
  if (each.commanderOfShip && !group.ship?.card) return [];
  const out = new Set(
    [...(table.attempt!.timed ?? []).filter((t) => t.targetId === dilemma.id), ...(table.turnTimed ?? [])].flatMap((t) =>
      t.selection === 'excludeChosen' && t.excluded ? [t.excluded] : [],
    ),
  );
  const shipTitle = group.ship?.card ? rowCardTitleOf(group.ship.card) : '';
  return group.cards
    .filter(
      (c) =>
        !c.stopped &&
        isPersonnelCard(c) &&
        !out.has(c.id) &&
        ((each.card && c.id === sourceId) ||
          ((!a.who || downloadTakes({ test: a.who }, c.card)) &&
            (!each.commanderOfShip || (!!group.ship && isCommanderOf(String(cardAboard(c, group.ship).card?.keywords ?? ''), shipTitle))))),
    )
    .map((c) => c.id);
}

/**
 * The span during which an attempt ability may be used (#2005): the `during` of the "While" that opens its ability in
 * its card's definition, `attemptingMission` or `facingDilemma`. A row with no definition (an invented card of a test)
 * reads its `window`.
 */
export function spanOfAttemptAbility(a: AttemptAbility): Span | undefined {
  const ability = cardDefinitionOf(a.title)?.abilities.filter((x) => x.model?.concern === 'attemptAbility')[a.index];
  // A "When … is facing a dilemma" interrupt (#2398) opens at `dilemma.action`, the moments of the facing.
  if (ability)
    return 'while' in ability.opens
      ? ability.opens.during
      : 'when' in ability.opens && ability.opens.when === 'dilemma.action'
        ? 'facingDilemma'
        : undefined;
  return windowOf(a) === 'facingDilemma' ? 'facingDilemma' : 'attemptingMission';
}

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
  const missionPasses = (a: AttemptAbility) =>
    !a.mission || missions((view ??= tableViewOf(table)), { ...a.mission, index: missionIndex }).length > 0;
  // "While this personnel is facing a space dilemma" (#2976): the faced dilemma's type, a dual one ("d") for both.
  const facedDilemmaPasses = (a: AttemptAbility) => {
    const test = a.facedDilemma;
    if (!test) return true;
    // "That does not require a skill" (#2981).
    if (test.requiresSkill !== undefined && facedDilemmaRequiresSkillOf(table) !== test.requiresSkill) return false;
    // "The last dilemma" (#2841): the faced one is the top card of the stack, so the last is the only one.
    if (test.last && table.dilemmaStack.length !== 1) return false;
    if (!test.type) return true;
    const type = String(facedDilemmaOf(table)?.card?.dilemmatype ?? '').toLowerCase();
    return type === 'd' || type === test.type[0];
  };
  const personnel = group.cards.filter((c) => !c.stopped && !!c.card && String(c.card.type ?? '').toLowerCase() === 'personnel');
  // "Present with three of your personnel who each have a cost of 2" (#2194, #2312): the others of the group that pass
  // the card test, read on the printed card: a cost modifier changes the cost of a play, not a card in play.
  const presentWithHolds = (source: CardInstance, a: AttemptAbility) =>
    !a.presentWith ||
    personnel.filter((c) => c.id !== source.id && downloadTakes(a.presentWith!, withTableKeywords(table, c))).length >= a.presentWith.count;
  // "Your personnel present with three [Voy] Treachery personnel" (#2598): each entry counted among the others than the
  // chosen target, read as `presentWith` reads them.
  const targetPresentWithHolds = (target: CardInstance, a: AttemptAbility) =>
    (a.targetPresentWith ?? []).every((p) => personnel.filter((c) => c.id !== target.id && downloadTakes(p, c.card)).length >= p.count);
  const open = (source: CardInstance, a: AttemptAbility) =>
    spanHolds(spans, spanOfAttemptAbility(a)) &&
    missionPasses(a) &&
    facedDilemmaPasses(a) &&
    // An interrupt's play requirement (#2611), read at the attempted mission.
    (!a.condition || a.condition.holds((view ??= tableViewOf(table)), { missionIndex, id: source.id })) &&
    presentWithHolds(source, a) &&
    // An examine is offered on the top dilemma at 3.b (#2194, #2307), or on the bottom one while a dilemma is faced and
    // the stack holds a face-down card below it (#2618).
    (!examineStepOf(a) ||
      (examinesTopDilemma(a) && !!aboutToRevealEventOf(table)) ||
      (examinesBottomDilemma(a) && !!examinableBottomDilemmaOf(table))) &&
    // A cost of a card present (#2788, Hugh's "your equipment present") reads the attempting group.
    (!a.cost || costPayable(table, a.cost, source.id, { handPicks: true, group: group.cards })) &&
    abilityUsable(log, table.turn, { kind: 'attemptAbility', id: source.id, index: a.index }, a.limit, faced);
  const offers: AttemptAbilityOffer[] = [];
  const offer = (card: CardInstance, ability: AttemptAbility, target: CardInstance) =>
    offers.push({ id: card.id, name: nameOf(card), ability, targetId: target.id, targetName: nameOf(target) });
  // "Your [Kli] personnel" (#2398): the target of a row of the core or the hand passes the row's card test, if any.
  const may = (a: AttemptAbility, target: CardInstance) =>
    (!a.who || downloadTakes({ test: a.who }, target.card)) && targetPresentWithHolds(target, a);
  // A chosen personnel of the group (#2788): one that the row names, with a value to gain and a card to pay the cost for it.
  const chosenTargets = (card: CardInstance, a: AttemptAbility) =>
    personnel.filter(
      (target) =>
        may(a, target) &&
        gainPickable(table, a, target.id) &&
        (!a.cost || costPayable(table, a.cost, card.id, { handPicks: true, targetId: target.id, group: group.cards })),
    );
  // The personnel a row may leave out of the faced dilemma's random selections (#2611): those it names that are not left
  // out of them yet, before the dilemma's first action, as Overrun's change; none with no faced dilemma.
  // A row with `max` (#2918) offers no more once its card left out that many; one with `another` never its card.
  const excludable = (card: CardInstance, a: AttemptAbility, selection: ChangeSelectionStep) => {
    const dilemma = facedDilemmaOf(table);
    if (!dilemma || !selectionChangeRevealOf(table, selection)) return [];
    // An exclusion until the end of the turn (#2919) leaves its personnel out of this dilemma's selections too.
    const out = [...(table.attempt!.timed ?? []).filter((t) => t.targetId === dilemma.id), ...(table.turnTimed ?? [])].filter(
      (t) => t.selection === 'excludeChosen',
    );
    // "If he is an eligible target for a random selection" (#2919): a personnel left out of them is none. L'Kor's second
    // Klingon belongs to the use that may have left him out.
    if (selection.after === undefined && out.some((x) => x.excluded === card.id)) return [];
    const own = out.filter((t) => t.sourceId === card.id);
    if (selection.max !== undefined && own.length >= selection.max) return [];
    // A row with `after` (#2918) goes on with the uses that chose a personnel it names: L'Kor's second Klingon.
    if (
      selection.after !== undefined &&
      personnel.filter((p) => may(a, p) && own.some((t) => t.excluded === p.id)).length < selection.after
    )
      return [];
    return personnel.filter(
      (target) =>
        may(a, target) &&
        !out.some((t) => t.excluded === target.id) &&
        !(selection.another && target.id === card.id) &&
        !(selection.self && target.id !== card.id),
    );
  };
  for (const card of personnel) {
    // A personnel that cannot use its abilities for a time offers none (#2483); it is still present.
    if (cannotUseOnTable(table, card.id)) continue;
    for (const ability of attemptAbilitiesOfTitle(nameOf(card))) {
      if (sourceOf(ability) !== 'self') continue;
      const replace = replaceStepOf(ability);
      if (replace) {
        // "Your Drone present" (#2085): each unstopped personnel of the group with the keyword, itself too.
        if (!replaceOptionsOf(table, replace).length || !open(card, ability)) continue;
        for (const target of personnel) if (hasKeywordOnTable(table, target.id, replace.keyword)) offer(card, ability, target);
        continue;
      }
      // "One of your [Baj] personnel present" (#2921): each unstopped personnel of the group of the affiliation, itself too.
      // "A [TNG] personnel you own present" (#2980): each of the test with a replacement of its cost; one of the hand
      // leaves enough cards beside it for the cost.
      const exchange = presentExchangeOf(ability);
      if (exchange) {
        const fromHand = exchange.replacement.place.kind === 'hand';
        if (fromHand && table.hand.length <= handCostCountOf(ability)) continue;
        if (!open(card, ability)) continue;
        for (const target of personnel)
          if (exchangeTargetTakes(exchange, target) && exchangeOptionsOf(table, exchange, target).length) offer(card, ability, target);
        continue;
      }
      // "Exchange two cards in hand with an interrupt beneath your {Ferenginar}" (#2921): one offer, to the card itself,
      // while the hand holds that many and a card there passes the test.
      const handExchange = handExchangeOf(ability);
      if (handExchange) {
        if (table.hand.length < handExchange.original.count || !handExchangeOptionsOf(table, handExchange).length) continue;
        if (open(card, ability)) offer(card, ability, card);
        continue;
      }
      // A gained "may be excluded from random selections" (#2913, James T. Kirk Experienced Commander): as Shrouded in
      // Light's, one offer per personnel it names that is not left out yet.
      const selection = selectionChangeStepOf(ability);
      // "You may exclude each corresponding Commander present aboard his or her ship" (#2981): one offer, to the card,
      // while one of the group it names is not left out yet, before the dilemma's first action.
      if (selection?.to === 'excludeChosen' && selection.each) {
        if (selectionChangeRevealOf(table, selection) && excludedGroupOf(table, card.id, ability).length && open(card, ability))
          offer(card, ability, card);
        continue;
      }
      if (selection?.to === 'excludeChosen') {
        if (open(card, ability)) for (const target of excludable(card, ability, selection)) offer(card, ability, target);
        continue;
      }
      // "While a personnel present is facing a dilemma" (#2788): one offer per personnel present it names, itself too.
      if (targetsChosenPersonnel(ability)) {
        if (open(card, ability)) for (const target of chosenTargets(card, ability)) offer(card, ability, target);
        continue;
      }
      const step = modifyStepOf(ability);
      // "Each Bajoran Resistance personnel present" (#2969, `involved`): one offer, to the card, while one of them attempts.
      if (step?.target === 'involved' && !involvedOf(table, ability, card.id).length) continue;
      const target = step?.target === 'itsShip' ? group.ship : card;
      if (!target || !open(card, ability)) continue;
      offer(card, ability, target);
    }
  }
  // A ship or an equipment of the group (#2788): the attempting ship, "a personnel aboard this ship", and each equipment
  // of the away team or the crew, "your … personnel present", each to a chosen personnel of the group.
  const equipment = group.cards.filter((c) => !!c.card && String(c.card.type ?? '').toLowerCase() === 'equipment');
  for (const card of [...(group.ship ? [group.ship] : []), ...equipment]) {
    if (!card.card || cannotUseOnTable(table, card.id)) continue;
    for (const ability of attemptAbilitiesOfTitle(nameOf(card))) {
      if (sourceOf(ability) !== 'group' || !open(card, ability)) continue;
      for (const target of chosenTargets(card, ability)) offer(card, ability, target);
    }
  }
  for (const card of table.core) {
    if (!card.card) continue;
    for (const ability of attemptAbilitiesOfTitle(nameOf(card))) {
      if (sourceOf(ability) !== 'core' || !open(card, ability)) continue;
      // A change of who makes the faced dilemma's selections (#2528, Overrun) goes to no personnel: one offer, its target
      // that dilemma, while no change of the same kind is on it and before its first action, so no selection it already
      // made changes mode and the kept roll is taken again whole.
      const selection = selectionChangeStepOf(ability);
      if (selection) {
        const dilemma = facedDilemmaOf(table);
        const already = (table.attempt!.timed ?? []).some((t) => t.targetId === dilemma?.id && t.selection === selection.to);
        if (dilemma && !already && selectionChangeRevealOf(table, selection)) offer(card, ability, dilemma);
        continue;
      }
      // A change of each personnel the row names (#2564, `involved`): one offer, its target the event, while one of them
      // attempts and a gain has a value to give.
      if (ability.steps.some((st) => (st.kind === 'gain' || (st.kind === 'modify' && 'target' in st)) && st.target === 'involved')) {
        if (involvedOf(table, ability, card.id).length && gainPickable(table, ability, card.id)) offer(card, ability, card);
        continue;
      }
      // A change of the ship the chosen personnel is aboard (#2563, Helping Hand): only a personnel of the attempting
      // ship's crew, so none at a planet mission; a cost relative to the target needs a card to pay it for that target.
      const toShip = modifyStepOf(ability)?.target === 'chosenPersonnelShip';
      const aboard = (target: CardInstance) => !toShip || (!!group.ship && (group.ship.crew ?? []).some((c) => c.id === target.id));
      const payableFor = (target: CardInstance) =>
        !ability.cost || costPayable(table, ability.cost, card.id, { handPicks: true, targetId: target.id });
      for (const target of personnel) if (may(ability, target) && aboard(target) && payableFor(target)) offer(card, ability, target);
    }
  }
  // An interrupt of the hand (#2401), one copy of each title: the copies offer the same. A chosen target is one of the
  // personnel the ability names (`who`), and a gain needs a skill to give it; an `involved` change is one offer, its
  // target the interrupt itself, while one personnel it names is involved.
  // A "When … is facing a dilemma" row (#2398) is offered within these steps while its span, the facing, holds (`open`).
  // "(When/While) . . . is attempting a mission" triggers process and may be used at any time until the end of step
  // 4.a (3.h), and until the end of the mission attempt (5.a) (Glossary › attempting missions, p. 16): while a dilemma
  // is faced, and once the stack is empty, never while the dilemmas are drawn and chosen.
  const inAttemptingSteps = spanHolds(spans, 'facingDilemma') || spanHolds(spans, 'checkingRequirements');
  const titles = new Set<string>();
  // The interrupts a `playFrom` row opens (#2517) come after the hand, so a title with a copy in the hand offers that copy.
  for (const { instance: card } of asIfInHandOf(table)) {
    if (!card.card) continue;
    const title = cardTitleOf(nameOf(card)).toLowerCase();
    if (titles.has(title)) continue;
    titles.add(title);
    for (const ability of attemptAbilitiesOfTitle(nameOf(card))) {
      if (sourceOf(ability) !== 'hand' || !inAttemptingSteps || !open(card, ability)) continue;
      // A personnel left out of the faced dilemma's random selections (#2611, Shrouded in Light): one offer per personnel
      // the row names that is not left out of them yet, before the dilemma's first action, as Overrun's change.
      const selection = selectionChangeStepOf(ability);
      if (selection?.to === 'excludeChosen') {
        for (const target of excludable(card, ability, selection)) offer(card, ability, target);
        continue;
      }
      // A change of the faced dilemma's next random selection (#2690, Lying in Wait): one offer, its target that dilemma,
      // once each dilemma.
      if (selection) {
        const dilemma = facedDilemmaOf(table);
        const already = (table.attempt!.timed ?? []).some((t) => t.targetId === dilemma?.id && t.selection === selection.to);
        if (dilemma && !already && selectionChangeRevealOf(table, selection)) offer(card, ability, dilemma);
        continue;
      }
      if (!targetsChosenPersonnel(ability)) {
        // A change of the faced dilemma's requirements (#2400) needs a skill there to replace, or an attribute (#2609).
        // "Your personnel present with three [Voy] Treachery personnel" (#2618, Triquadric Algorithms): one of the
        // personnel it names with the others its `targetPresentWith` counts.
        if (involvedOf(table, ability, card.id).some((t) => targetPresentWithHolds(t, ability)) && requirementPickable(table, ability))
          offer(card, ability, card);
        continue;
      }
      // A gain needs a value to give the target (`gainPickable`), a skill or a personnel to copy (#2398); a cost relative
      // to the target, a card to pay it with for that target (#2399, Infinite Combinations' "a personnel of a different
      // species").
      const payableFor = (target: CardInstance) =>
        !ability.cost || costPayable(table, ability.cost, card.id, { handPicks: true, targetId: target.id });
      const targets = personnel.filter((target) => may(ability, target) && gainPickable(table, ability, target.id) && payableFor(target));
      // A named value every one of them loses (#2610, Reconfigure) is one offer: the first stands for "that personnel".
      for (const target of losesNamedFromAll(ability) ? targets.slice(0, 1) : targets) offer(card, ability, target);
    }
  }
  return offers;
}
