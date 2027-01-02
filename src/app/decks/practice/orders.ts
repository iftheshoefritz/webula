// The cards of the table that may use an order (#1866), each from its own place: a personnel or an equipment in
// an away team or a crew, a ship on a ship row, a mission card in its slot (#2857), an event in the core or placed on a mission card, and an interrupt in
// the hand (#2402), or one a `playFrom` row lets the player play as if it were in hand (#2517, `asIfInHandOf`), whose
// use plays it. The order
// registry is `src/lib/orderModels/`; the record is in `game/record/`, the reducer in `game/gameReducer.ts` and the pending order in `game/pending.ts`.

import { cardDisplayName } from '../../../lib/cardCount';
import { rowCardTitleOf, rowPrintedCardTitleOf } from '../../../lib/cardTitle';
import {
  discardableFromHand,
  downloadTakes,
  isDamageCard,
  type DownloadTest,
  type ChooseValueOf,
  type ChooseOneOption,
  type NameCardOf,
  type BeneathPickedMissionTo,
  type ShipRowTo,
  type YourShipOf,
  type RemoveDamageInstruction,
  type ScoreInstruction,
  type UnstopInstruction,
  type RemoveOf,
} from '../../../lib/effectSteps';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { unhandledKind } from '../../../lib/unhandledKind';
import { isCommanderOf } from '../../../lib/commander';
import { isHeadquarters } from '../../../lib/playPlaces/words';
import { AFFILIATIONS, SKILLS } from '../../../lib/missionRequirements';
import { costFactsOf } from './costFacts';
import {
  costOptionsOf,
  costPickCount,
  destroyScopesOf,
  pickStepsOf,
  stepIsRandom,
  stepNeedsPick,
  type Cost,
  type CostStep,
  type HandPick,
} from '../../../lib/costSteps';
import { OrderModel, orderModelsOf } from '../../../lib/orderModels';
import { dilemmaTitleOf } from './dilemmaTitles';
import { affiliationOf } from './keptAffiliation';
import { personnelCandidateGroups } from './personnelChoice';
import { cardAboard, modifierCardOf, printedCostOf, tableReadOf, tableViewOf } from './tableView';
import { hasSkillRequiredByItsMission, personnel, type TableView, type ViewTableCard } from '../../../lib/tableView';
import {
  attributeOf,
  beneathRulesOf,
  headquartersPlacementMissionsOf,
  shipOnRow,
  skillsGainedOf,
  skillsLostBySelf,
  skillsLostOf,
  timedLostSkillsOf,
  timedReducedSkillsOf,
  timedSkillsKeptOf,
  timedSkillsOf,
  withoutReducedLevels,
} from '../../../lib/modifiers';
import { skillLevelsOf } from '../../../lib/attemptAbilities';
import { stoppableFacingDilemma } from '../../../lib/triggers/titles/aboutTo';
import { cannotBeStoppedOn, facedDilemmaOf, findInstanceAnywhere, type CardInstance, type TableState } from './tableReducer';
import type { RecordEntry } from './game/record/entries';
import { cannotUseOnTable, commandedCardsOf, commandedNotOwnedOf, selectedCardsOf } from './game/select';
import { asIfInHandOf } from './playFrom';
import { beginGroupsOf } from './game/combat';
import { isStaffed } from './game/staffed';
import { commanderInPlayOf, ownerOf } from './playRules';

/** A card on the table with an order: the card, its name, the order, and the group it stands in, when any. */
export interface OrderCard {
  instance: CardInstance;
  name: string;
  model: OrderModel;
  /** The away team or the crew the card stands in, for "your equipment present". */
  group?: CardInstance[];
}

const typeOf = (c: CardInstance): string => String(c.card?.type ?? '').toLowerCase();

/** Every order of every card of the table that stands in its own place, in table order. */
export function orderCardsOf(table: TableState): OrderCard[] {
  const out: OrderCard[] = [];
  const add = (instance: CardInstance, types: string[], group?: CardInstance[], missionIndex?: number) => {
    if (!instance.card || !types.includes(typeOf(instance))) return;
    // A card that cannot use its abilities for a time offers no order (#2483). Only that mark: a stopped card's orders
    // are still offered, as before, the owner's decision on #2483.
    if (cannotUseOnTable(table, instance.id)) return;
    const name = cardDisplayName(instance.card);
    for (const model of orderModelsOf(name)) {
      // An order on an opponent's dilemma pile (#2026) only in a bot game, where the table's pile is the bot's.
      if (model.needsOpponentDilemmaPile && table.opponent !== 'bot') continue;
      // An order on the player's own dilemma pile (#2553, Optimism) never in a bot game, where the table's pile is the bot's.
      if (model.needsOwnDilemmaPile && table.opponent === 'bot') continue;
      // An order whose text names a condition the table enforces (#2857).
      if (model.offeredWhile && !model.offeredWhile.holds(costFactsSource(costFactsOf(table)), { id: instance.id, missionIndex })) continue;
      out.push({ instance, name, model, ...(group ? { group } : {}) });
    }
  };
  for (const [i, slot] of table.missions.entries()) {
    // The mission card itself (#2857): its order, Genesis Planet's, is its front's or its back's by its `offeredWhile`.
    if (slot.mission) add(slot.mission, ['mission'], undefined, i);
    // The mission a personnel or an equipment is at too (#3055, Markus Forbes's "If this personnel is at a non-headquarters
    // mission").
    for (const c of slot.awayTeam) add(c, ['personnel', 'equipment'], slot.awayTeam, i);
    for (const ship of slot.ships) {
      // The mission the ship is at (#2841, Assimilated Transport's "at one of your non-headquarters missions").
      add(ship, ['ship'], undefined, i);
      const crew = ship.crew ?? [];
      for (const c of crew) add(c, ['personnel', 'equipment'], crew, i);
    }
    for (const c of slot.mission?.placedOn ?? []) add(c, ['event']);
  }
  for (const c of table.core) add(c, ['event']);
  // An interrupt's order is used from the hand (#2402): "You may execute only one order at a time. This includes playing
  // interrupts" (Rulebook v4, 2. Execute Orders, p. 10). Its use plays it (`orderUseState`). An interrupt placed on a
  // card that lets the player play it as if it were in hand (#2517) is offered as the hand's.
  for (const { instance } of asIfInHandOf(table)) add(instance, ['interrupt']);
  return out;
}

/** The order `index` of the card `id`, where the card stands in its own place, or null. */
export const orderCardOf = (table: TableState, id: string, index: number): OrderCard | null =>
  orderCardsOf(table).find((o) => o.instance.id === id && o.model.index === index) ?? null;

/**
 * The cards the cost step `step` of an order may take (`costCandidates`), by default the first step that takes a pick.
 * None for a cost with no pick.
 */
export const orderCostCandidates = (table: TableState, order: OrderCard, step?: CostStep, option?: number): CardInstance[] => {
  const of = step ?? pickStepsOf(order.model.cost)[0];
  return of ? costCandidates(table, of, order.instance.id, order.group, option) : [];
};

/** The cards of the discard pile, never one removed from the game, which the practice table keeps there too. */
export const discardPileCards = (table: TableState): CardInstance[] => table.discard.filter((c) => !c.removedFromGame);

// The cards of the hand that pass the test of a pick of the hand, never the source itself (Sulan Chief Surgeon #2022,
// Security Drills #1957).
const handPicks = (
  table: TableState,
  of: Pick<HandPick, 'test' | 'notSpeciesOfTarget' | 'sameClassAsTargetShip' | 'sameTitleAsCommandedUnique'>,
  sourceId: string,
  targetId?: string,
): CardInstance[] => {
  // Optimism (#2553): the card titles of the unique cards the player commands.
  const titles = of.sameTitleAsCommandedUnique
    ? new Set(commandedCardsOf(table).flatMap((c) => (String(c.card?.unique ?? '').toLowerCase() === 'y' ? [rowCardTitleOf(c.card)] : [])))
    : null;
  return table.hand.filter(
    (c) =>
      c.id !== sourceId &&
      (!of.test || downloadTakes({ test: of.test }, c.card)) &&
      (!of.notSpeciesOfTarget || targetId === undefined || !sharesSpecies(table, c, targetId)) &&
      (!of.sameClassAsTargetShip || targetId === undefined || sameClassAsShipOf(table, c, targetId)) &&
      (!titles || titles.has(rowCardTitleOf(c.card))),
  );
};

/** The species of a card row, lowercased, each of a "Human/Vulcan" cell. */
const speciesOf = (c: CardInstance | undefined): string[] =>
  String(c?.card?.species ?? '')
    .toLowerCase()
    .split('/')
    .map((x) => x.trim())
    .filter(Boolean);

/** The printed class of a ship row, lowercased: "" for none. */
const classOf = (c: CardInstance | undefined): string =>
  String(c?.card?.class ?? '')
    .trim()
    .toLowerCase();

/**
 * Whether the card `c` is a ship of the class of the ship the personnel `targetId` is aboard (#2563, Helping Hand): the
 * ship whose crew holds it. A personnel aboard no ship, or a ship with no class, matches no card.
 */
function sameClassAsShipOf(table: TableState, c: CardInstance, targetId: string): boolean {
  const ship = table.missions.flatMap((m) => m.ships).find((sh) => (sh.crew ?? []).some((p) => p.id === targetId));
  const wanted = classOf(ship);
  return String(c.card?.type ?? '').toLowerCase() === 'ship' && wanted !== '' && classOf(c) === wanted;
}

/** Whether the card `c` shares a printed species with the card `targetId` of the table (#2399). */
function sharesSpecies(table: TableState, c: CardInstance, targetId: string): boolean {
  const target = speciesOf(findInstanceAnywhere(table, targetId)?.instance);
  return speciesOf(c).some((sp) => target.includes(sp));
}

// Whether the personnel `p` has a current attribute above the value (#2621, Essential Regrets' "Integrity>6"): the
// attribute as the table modifies it, the attempt's gains counted (`attributeOf`), never the printed one.
const attributeAboveOf = (
  view: TableView | null,
  p: ViewTableCard | undefined,
  above: { quantity: 'integrity' | 'cunning' | 'strength'; value: number },
): boolean => !!view && !!p && attributeOf(view, p, above.quantity) > above.value;

/**
 * The cards the cost step `step` of the ability of the card `sourceId` may take, for an order or an attempt ability
 * (#1957, #2296): each selector's own. `group` is the source's away team or crew, for a card present. None for a step
 * with no pick, such as a discard of the top of the deck (#2012). For a step with options (#2016), the cards of the
 * option `option`, none with no option chosen.
 */
export function costCandidates(
  table: TableState,
  step: CostStep,
  sourceId: string,
  group?: CardInstance[],
  option?: number,
  targetId?: string,
): CardInstance[] {
  switch (step.kind) {
    case 'discard': {
      // A pick relative to the use's target (#2399, Infinite Combinations) reads `targetId`; with none, every card.
      if (step.of.kind === 'fromHand') return handPicks(table, step.of, sourceId, targetId);
      // Opportunity Seized (#2624): the player's own cards beneath their mission of the title.
      // Nog Drill Instructor (#3042): of the cost's test, "an equipment".
      if (step.of.kind === 'beneathMission') {
        const test = step.of.test;
        return beneathMissionCards(table, step.of.title).filter((c) => !test || downloadTakes({ test }, c.card));
      }
      const chosen = step.of.kind === 'fromHandChoice' && option !== undefined ? step.of.options[option] : undefined;
      // An option of the top of the draw deck (#2504) takes its count of cards from the top, with no pick.
      if (chosen?.drawDeckTop) return table.drawDeck.slice(0, chosen.count);
      return chosen ? handPicks(table, chosen, sourceId) : [];
    }
    case 'stop': {
      if (step.of.kind !== 'yourPersonnel') return [];
      // "Stop one of your personnel present" (#1960): only the personnel of the source's own group.
      const { test, present, aboardShip, presentWithSubject, attributeAbove, skillRequiredHere } = step.of;
      const members = present ? new Set((group ?? []).map((c) => c.id)) : null;
      const groups = personnelCandidateGroups(table);
      // "stop one of your [E] personnel present to prevent that" (#2621): the group of the personnel the use is for, him
      // excluded; none with no such personnel.
      const withSubject = presentWithSubject ? groups.find((g) => g.cards.some((c) => c.card.id === targetId)) : undefined;
      if (presentWithSubject && !withSubject) return [];
      const view = presentWithSubject || attributeAbove || skillRequiredHere ? tableViewOf(table) : null;
      const viewed = (id: string) => (view ? personnel(view, { unstopped: true }).find((p) => p.id === id) : undefined);
      // Edward Jellico Brusque Martinet (#3053): a skill the mission he is at requires.
      const skilledHere = (id: string) => {
        const p = viewed(id);
        return !!view && !!p && hasSkillRequiredByItsMission(view, p);
      };
      return (withSubject ? [withSubject] : groups)
        .flatMap((g) => g.cards.map((c) => c.card))
        .filter(
          (c) =>
            (!members || members.has(c.id)) &&
            // One that cannot be stopped (#3090) pays no cost that stops it.
            !cannotBeStoppedOn(table, c.id) &&
            (!aboardShip || shipAboardOf(table, c.id) !== undefined) &&
            downloadTakes({ test }, c.card) &&
            (!withSubject || (c.id !== targetId && !!view && stoppableFacingDilemma(view, c.id))) &&
            (!attributeAbove || attributeAboveOf(view, viewed(c.id), attributeAbove)) &&
            (!skillRequiredHere || skilledHere(c.id)),
        );
    }
    // Rudolph Ransom Devious Captain (#3018): "choose two of your stopped [Voy] Treachery personnel present", and Tasha Yar
    // Tactical Officer's "one of your personnel present", an unstopped one: of the source's own group, never the source.
    case 'choose': {
      const { test, stopped } = step.of;
      return (group ?? []).filter(
        (c) =>
          c.id !== sourceId &&
          !!c.stopped === !!stopped &&
          typeOf(c) === 'personnel' &&
          commanderInPlayOf(c) === 'player' &&
          downloadTakes({ test }, c.card),
      );
    }
    // Umat'Adan Eager Fifth (#2975): "return your non-Alpha Jem'Hadar present", an unstopped personnel of the player's
    // that passes the test, with `present` of the source's own group, never the source itself.
    // Locutus' Borg Cube (#3052): with `thisShip`, of the crew of the ability's own ship.
    case 'return': {
      if (step.of.kind !== 'yourPersonnel') return [];
      const { test, present, thisShip } = step.of;
      const crew = thisShip ? (table.missions.flatMap((m) => m.ships).find((sh) => sh.id === sourceId)?.crew ?? []) : null;
      const members = present || crew ? new Set((crew ?? group ?? []).map((c) => c.id)) : null;
      return personnelCandidateGroups(table)
        .flatMap((g) => g.cards.map((c) => c.card))
        .filter(
          (c) =>
            c.id !== sourceId &&
            !c.stopped &&
            (!members || members.has(c.id)) &&
            commanderInPlayOf(c) === 'player' &&
            downloadTakes({ test }, c.card),
        );
    }
    // Discreet Inquiry (#2665): "reveal a personnel from hand", the cards of the hand that pass the test.
    case 'reveal':
      return step.of.kind === 'fromHand' ? handPicks(table, step.of, sourceId, targetId) : [];
    case 'kill': {
      // Face Off (#2557): "your captive", a personnel in the player's brig.
      if (step.of.kind === 'captive') return table.brig.filter((c) => typeOf(c) === 'personnel');
      // Left with No Choice (#2618): a personnel that passes the test in the crew of the player's ship of the card title.
      // The Killers Are Here (#2737): of a ship that passes a test, and with `engages` only one whose ship, without him, may
      // still begin an engagement: staffed, at a mission that is not a headquarters mission.
      if (step.of.kind === 'yourPersonnelAboard') {
        // With `thisShip` (#2841, Assimilated Transport), only aboard the ability's own card; with `notOwned`, only a personnel
        // the player commands but does not own.
        const { shipTitled, ship: shipTest, test, engages, thisShip, notOwned } = step.of;
        return table.missions
          .filter((m) => !engages || (!!m.mission && !isHeadquarters(m.mission.card)))
          .flatMap((m) => m.ships)
          .filter(
            (ship) =>
              !!ship.card &&
              (!thisShip || ship.id === sourceId) &&
              (shipTitled === undefined || rowCardTitleOf(ship.card) === shipTitled.toLowerCase()) &&
              (shipTest === undefined || downloadTakes({ test: shipTest }, ship.card)),
          )
          .flatMap((ship) =>
            (ship.crew ?? []).filter(
              (c) =>
                typeOf(c) === 'personnel' &&
                downloadTakes({ test }, c.card) &&
                (!notOwned || ownerOf(c) !== 'player') &&
                (!engages || isStaffed({ ...ship, crew: (ship.crew ?? []).filter((o) => o.id !== c.id) }, table)),
            ),
          );
      }
      // The Order of Things and Immoral Choice (#2617): one of the player's personnel that passes the test, present with
      // the personnel the use is for (unstopped, in his away team or crew, never him), or in an away team at a planet mission.
      if (step.of.kind === 'yourPersonnel') {
        const { test, present, presentWithSubject, onPlanet, presentWith } = step.of;
        // John Frederick Paxton Man of His Word (#3023): "your [SF] Dissident personnel present", one of the source's group,
        // the source too: the text has no "another". Never a stopped one: "You cannot use another card's text to affect one of
        // your stopped personnel or ships." (Glossary › stopped, p. 20)
        const members = present ? new Set((group ?? []).flatMap((c) => (c.stopped ? [] : [c.id]))) : null;
        // Vorta Discipline (#2646): an unstopped one in an away team or crew with another unstopped personnel of the
        // player's that passes `presentWith`; a personnel is never his own partner.
        const partnered = presentWith
          ? new Set(
              personnelCandidateGroups(table).flatMap((g) => {
                const own = g.cards.map((c) => c.card).filter((c) => commanderInPlayOf(c) === 'player');
                return own.filter((c) => own.some((o) => o.id !== c.id && downloadTakes({ test: presentWith }, o.card))).map((c) => c.id);
              }),
            )
          : null;
        return killYourPersonnelCandidates(table, test, presentWithSubject, onPlanet, targetId).filter(
          (c) => (!partnered || partnered.has(c.id)) && (!members || members.has(c.id)),
        );
      }
      return [];
    }
    // Grav-Plating Trap (#2403): a card the player commands that passes the test, "one of your non-Hand Weapon equipment";
    // with `present` (#2617, Brutal Experiments), only one of the source's group.
    // With `presentWithSubject` (#2868, Earring of Li Nalas), only one of the away team or crew of the personnel `targetId`;
    // with `or`, one of any of its scopes. With `costAtLeastFacedDilemma` (#3023, Naomi Wildman Astrometrics Officer), only
    // one whose printed cost is at least the faced dilemma's; none with no dilemma faced.
    case 'destroy': {
      if (step.of.kind !== 'commanded') return [];
      const scopes = destroyScopesOf(step.of);
      const subjectGroup = new Set(groupHolding(table, targetId).map((c) => c.id));
      const members = new Set((group ?? []).map((c) => c.id));
      const faced = facedDilemmaOf(table);
      return commandedCardsOf(table).filter((c) =>
        scopes.some(
          ({ test, present, presentWithSubject, costAtLeastFacedDilemma }) =>
            (!present || members.has(c.id)) &&
            (!presentWithSubject || (subjectGroup.has(c.id) && c.id !== targetId)) &&
            (!costAtLeastFacedDilemma || (!!faced && printedCostOf(c) >= printedCostOf(faced))) &&
            downloadTakes({ test }, c.card),
        ),
      );
    }
    case 'remove': {
      // Covenant (#2398): the cards of the discard pile that pass the test, never one removed from the game already.
      if (step.of.kind === 'fromDiscardPile') {
        const { test } = step.of;
        return discardPileCards(table).filter((c) => downloadTakes({ test }, c.card));
      }
      // Reyga Young Scientist (#3024): the player's own cards beneath their mission of the title that pass the test.
      if (step.of.kind === 'beneathMission') {
        const { test } = step.of;
        return beneathMissionCards(table, step.of.title).filter((c) => downloadTakes({ test }, c.card));
      }
      return [];
    }
    case 'place': {
      const of = step.of;
      if (of.kind === 'fromHand') return handPicks(table, of, sourceId);
      // Seven of Nine Part of the Greater Whole (#3052): of the place's test too, "your Drone present".
      if (of.kind === 'present')
        return (group ?? []).filter(
          (c) => c.id !== sourceId && of.types.includes(typeOf(c)) && (!of.test || downloadTakes({ test: of.test }, c.card)),
        );
      // Renewal Scroll (#1837): the cards of the discard pile that pass the test, never one removed from the game.
      if (of.kind === 'fromDiscardPile') return discardPileCards(table).filter((c) => downloadTakes({ test: of.test }, c.card));
      // "a personnel you command but do not own" (#2449): the cards the player commands and the bot owns that pass the test.
      if (of.kind === 'commandedNotOwned') return commandedNotOwnedOf(table).filter((c) => downloadTakes({ test: of.test }, c.card));
      // Rule of Acquisition #239 (#2620): the player's own cards beneath their mission of the title.
      if (of.kind === 'pickedFromSource') return beneathMissionCards(table, of.source.title);
      // Doctor Chaotica Ruler of the Cosmos (#2865): the cards placed on the player's events of the core that pass the test.
      if (of.kind === 'onYourEvents')
        return table.core.filter((e) => downloadTakes({ test: of.test }, e.card)).flatMap((e) => e.placedOn ?? []);
      return [];
    }
    // No pick: a counter change and a loss of skill levels on the ability's own card.
    case 'score':
    case 'lose':
      return [];
    default:
      unhandledKind(step);
      return [];
  }
}

// The kill of one of the player's personnel that passes `test` (#2617): present with the personnel `targetId` the use is
// for (unstopped, in his away team or crew, never him), in an away team at a planet mission, or any in play.
function killYourPersonnelCandidates(
  table: TableState,
  test: DownloadTest[],
  presentWithSubject: true | undefined,
  onPlanet: true | undefined,
  targetId: string | undefined,
): CardInstance[] {
  const withSubject = presentWithSubject
    ? personnelCandidateGroups(table).find((g) => g.cards.some((c) => c.card.id === targetId))
    : undefined;
  if (presentWithSubject && !withSubject) return [];
  const mine = (c: CardInstance) => typeOf(c) === 'personnel' && commanderInPlayOf(c) === 'player' && downloadTakes({ test }, c.card);
  if (withSubject) return withSubject.cards.map((c) => c.card).filter((c) => c.id !== targetId && mine(c));
  if (onPlanet) return table.missions.filter(isPlanetSlot).flatMap((slot) => slot.awayTeam.filter(mine));
  return commandedCardsOf(table, { stopped: true }).filter(mine);
}

/**
 * The skills of the card `id` on the table now (#2984), each spelled as `SKILLS` spells it, once per level: its printed
 * ones, those the table gives it (`skillsGainedOf`) and those an ability made it gain for a time (`timedSkillsOf`),
 * none while its own text takes them all (#2838, `skillsLostBySelf`), and without those it lost for a time, all of them
 * save those the losses keep (#2399, #3273, `timedSkillsKeptOf`), every level of one (#2610) or a number of levels
 * (#2984, `timedReducedSkillsOf`), and a level of each its own text makes it lose (#2837, `skillsLostOf`). None for a
 * card that is not on the table.
 */
export function skillLevelsOnTableOf(table: TableState, id: string): string[] {
  const card = findInstanceAnywhere(table, id)?.instance;
  if (!card) return [];
  const { view } = tableReadOf(table);
  if (skillsLostBySelf(view, modifierCardOf(card))) return [];
  const keptOnly = timedSkillsKeptOf(view, id);
  const lost = timedLostSkillsOf(view, id).map((k) => k.toLowerCase());
  const levels = [...skillLevelsOf(card.card?.skills), ...skillsGainedOf(view, modifierCardOf(card)), ...timedSkillsOf(view, id)];
  return withoutReducedLevels(
    levels.filter((k) => !lost.includes(k.toLowerCase()) && (!keptOnly || keptOnly.includes(k))),
    [...skillsLostOf(view, modifierCardOf(card)), ...timedReducedSkillsOf(view, id)],
  );
}

/** The levels of `skill` the card `id` has on the table now (#2984), as `skillLevelsOnTableOf` reads them. */
export const skillLevelOnTableOf = (table: TableState, id: string, skill: string): number =>
  skillLevelsOnTableOf(table, id).filter((k) => k.toLowerCase() === skill.toLowerCase()).length;

/** Whether the card `id` has on the table now a skill not of `except` (#3273), one a loss of all skills save those takes. */
export const losesASkill = (table: TableState, id: string, except: readonly string[] = []): boolean =>
  skillLevelsOnTableOf(table, id).some((k) => !except.includes(k));

/**
 * The options of the step `step` the hand can pay (#2016), by index: those with at least their count of candidates.
 * "You cannot play these cards unless you pay all of their costs" (Play and Draw Cards › Paying Costs, p. 8), so an
 * option the hand cannot pay is not offered. None for a step with no options.
 */
export const payableCostOptions = (table: TableState, step: CostStep, sourceId: string, group?: CardInstance[]): number[] =>
  costOptionsOf(step).flatMap((o, i) => (o.count > 0 && costCandidates(table, step, sourceId, group, i).length >= o.count ? [i] : []));

/**
 * What a trigger's offer reads of its cost (#2341): the group of a `present` stop, the moved ship's crew for a ship's
 * move, and the candidates of a random step.
 */
export interface CostCounts {
  group?: CardInstance[];
  randomOf: (step: CostStep) => string[];
}

/**
 * Whether the cost can be paid on this table, before any pick (#2020, #2296), the check of each step in order: a lost
 * point needs a point to lose, "If the cost is losing points, you must have points to lose to pay this cost and play
 * the card." (Play and Draw Cards › Paying Costs, p. 8), and a stop of the card `sourceId` needs it unstopped (#2026).
 * With `handPicks` (an attempt ability's offer, #2085), a discard of cards of the hand also needs its count of
 * candidates: Mardel Overseer's "discard a personnel from hand" is not offered with no personnel in hand. An order's
 * offer leaves the picks to its panel, which says there is none to choose. The offer of an order and of an attempt
 * ability leaves out one that cannot be paid; the payment (`costPaid`) refuses it on its own too.
 *
 * With `counts` (a trigger's offer, #2341), the check is the counts of every step instead, as a trigger's offer always
 * read them: a pick needs its count of candidates (Relam's "discard an event from hand" with no event in it, #2082),
 * a step with options one option the hand can pay, the top of the draw deck its count of cards (#2083, #2152), and a
 * random step a candidate (#2083, #2196), and a lost point a point to lose (#2462, Glossary › lose points, p. 17: "If
 * the cost … requires the player to lose points and that player does not have any points, … that action cannot be
 * taken."). A trigger's stop of its own card is offered as before.
 */
export const costPayable = (
  table: TableState,
  cost: Cost,
  sourceId?: string,
  opts: { handPicks?: boolean; counts?: CostCounts; targetId?: string; group?: CardInstance[] } = {},
): boolean =>
  cost.every((step) => {
    const { counts } = opts;
    if (step.kind === 'score') return step.points >= 0 || table.score > 0;
    // Chang Gorkon's Chief of Staff (#2984): "lose 2 Treachery" needs 2 Treachery on the table to lose.
    // Forra Gegen Unorthodox Theorist (#3273): "lose all his skills (except Honor)" needs a skill to lose.
    if (step.kind === 'lose' && 'allSkills' in step) return sourceId !== undefined && losesASkill(table, sourceId, step.except);
    if (step.kind === 'lose') return sourceId !== undefined && skillLevelOnTableOf(table, sourceId, step.skill) >= step.level;
    // Ferengi Computer (#2868): with no mission of the title, there is nowhere to place the card.
    if (step.kind === 'place' && step.to.kind === 'beneathMission' && missionSlotTitled(table, step.to.title) < 0) return false;
    if (counts) {
      if (stepIsRandom(step)) return counts.randomOf(step).length > 0;
      if (step.kind === 'discard' && step.of.kind === 'drawDeckTop') return table.drawDeck.length >= step.of.count;
      if (costOptionsOf(step).length) return payableCostOptions(table, step, sourceId ?? '', counts.group).length > 0;
      if (stepNeedsPick(step))
        return costCandidates(table, step, sourceId ?? '', counts.group, undefined, opts.targetId).length >= costPickCount(step);
      return true;
    }
    // `score` and `lose` returned above.
    switch (step.kind) {
      case 'stop':
        if (step.of.kind === 'thisCard' || step.of.kind === 'thisAndPresent')
          return sourceId === undefined || !(findInstanceAnywhere(table, sourceId)?.instance.stopped || cannotBeStoppedOn(table, sourceId));
        // Edward Jellico Brusque Martinet (#3053): with no such personnel present, a headquarters mission's too, the order is
        // not offered.
        if (step.of.kind === 'yourPersonnel' && step.of.skillRequiredHere)
          return costCandidates(table, step, sourceId ?? '', opts.group).length > 0;
        return true;
      case 'kill':
        // Face Off (#2557): with no captive in the brig there is none to kill, so the order is not offered.
        // Left with No Choice (#2618): with no such personnel aboard such a ship, neither ability is offered.
        // A kill of a personnel present (#3023) reads the source's `group`.
        if (step.of.kind === 'captive' || step.of.kind === 'yourPersonnelAboard' || step.of.kind === 'yourPersonnel')
          return costCandidates(table, step, sourceId ?? '', opts.group, undefined, opts.targetId).length >= costPickCount(step);
        // Any other random step is not rolled for an attempt ability.
        return !(opts.handPicks && stepIsRandom(step));
      case 'discard':
        // Opportunity Seized (#2624): with no Ferenginar, or none of the player's cards beneath it, the order is not offered.
        if (step.of.kind === 'beneathMission') return costCandidates(table, step, sourceId ?? '').length > 0;
        if (opts.handPicks && step.of.kind === 'fromHand')
          return costCandidates(table, step, sourceId ?? '', undefined, undefined, opts.targetId).length >= step.of.count;
        if (opts.handPicks && step.of.kind === 'drawDeckTop') return table.drawDeck.length >= step.of.count;
        // Random discards of the hand (#2641, The Rite of Emergence's "discard two random cards from hand"; #2604, Improved
        // Scenery's order) need a card each, never the card of the ability itself.
        if (step.of.kind === 'randomFromHand')
          return (
            table.hand.filter((c) => c.id !== sourceId).length >=
            cost.filter((s) => s.kind === 'discard' && s.of.kind === 'randomFromHand').length
          );
        return true;
      case 'remove':
        // Reyga Young Scientist (#3024): "remove two Rule cards from beneath your {Ferenginar}" needs two such cards.
        if (step.of.kind === 'beneathMission') return costCandidates(table, step, sourceId ?? '').length >= costPickCount(step);
        // A pick of the discard pile (#2398, Covenant) needs its count of cards to pick (#2599, Dark Secrets' two).
        if (opts.handPicks && step.of.kind === 'fromDiscardPile')
          return costCandidates(table, step, sourceId ?? '').length >= costPickCount(step);
        return true;
      case 'place':
        // Rule of Acquisition #239 (#2620): likewise for a place of a card from beneath it; Doctor Chaotica (#2865), of a
        // card on a Holoprogram event.
        if (step.of.kind === 'pickedFromSource' || step.of.kind === 'onYourEvents')
          return costCandidates(table, step, sourceId ?? '').length > 0;
        // Any other random step is not rolled for an attempt ability.
        return !(opts.handPicks && stepIsRandom(step));
      case 'choose':
        // A choice of personnel present (#3018): with fewer such personnel in the source's group, the ability is not offered.
        return costCandidates(table, step, sourceId ?? '', opts.group).length >= step.of.count;
      case 'return':
        // Umat'Adan Eager Fifth (#2975): with no such personnel in his group, the ability is not offered; Locutus' Borg Cube
        // (#3052) with none aboard the ship.
        if (step.of.kind === 'yourPersonnel') return costCandidates(table, step, sourceId ?? '', opts.group).length > 0;
        return true;
      case 'reveal':
        // A reveal of cards of the hand needs its count too (#2945, Juliana Tainer's "reveal three Androids from hand").
        if (opts.handPicks && step.of.kind === 'fromHand')
          return costCandidates(table, step, sourceId ?? '', undefined, undefined, opts.targetId).length >= step.of.count;
        return true;
      case 'destroy':
        // A destroy of a card the player commands (#2599, Advanced Tactical Training's "destroy one of your events") needs one.
        // With `present` (#2788, Hugh Rogue Borg's "your equipment present"), one of the source's `group`.
        if (opts.handPicks && step.of.kind === 'commanded') return costCandidates(table, step, sourceId ?? '', opts.group).length > 0;
        return true;
      default:
        unhandledKind(step);
        return true;
    }
  });

/**
 * The cards an order's random cost step may roll (#2604, Improved Scenery's "Discard a random card from hand"): the cards
 * of the hand other than the order's own card. None for any other step.
 */
export const orderRandomCandidatesOf = (table: TableState, step: CostStep, sourceId: string): string[] =>
  step.kind === 'discard' && step.of.kind === 'randomFromHand' ? table.hand.flatMap((c) => (c.id !== sourceId ? [c.id] : [])) : [];

/**
 * Whether the player can pay the cost of an option of a `chooseOne` (#2567, Tampering With Time's "stop one of your
 * [Fut] personnel"): the counts of its steps, as a trigger's offer reads them. An option with no cost always can. An
 * option that begins combat or an engagement (#2652, All-Out War's "begin combat or an engagement") can only while a
 * group may begin it, as an order's own combat (`pendingOrders`). An option that leads with a discard of the hand, no
 * "may", can only while a card of the hand passes its test (#3071, Data Loyal Brother's "you must discard an event from
 * hand or stop this personnel"): with none, the other option is the one the player can do. An option with a condition
 * (#3072) can only while it holds.
 */
export const chooseOnePayable = (table: TableState, option: ChooseOneOption, sourceId: string): boolean => {
  const lead = option.steps[0];
  return (
    (!option.condition || option.condition.holds(tableViewOf(table), { id: sourceId })) &&
    costPayable(table, option.cost ?? [], sourceId, { counts: { randomOf: () => [] } }) &&
    option.steps.every((step) => step.kind !== 'combat' || beginGroupsOf(table, step).length > 0) &&
    !(
      lead?.kind === 'discard' &&
      lead.of.kind === 'fromHand' &&
      !lead.may &&
      !discardableFromHand(lead.of, table.hand).some((c) => c.id !== sourceId)
    )
  );
};

/**
 * The personnel an `unstop` step of the ability of the card `sourceId` may unstop (#2020): the player's stopped
 * personnel that pass its test, never the brig, and with `present` only those of the source's own away team or
 * crew, where the source stands now, or (#3052) for a source the cost took out of play, the cards `leftPresent` its cost
 * recorded. The source is never one: it is an order's card, which only an unstopped card uses.
 */
export function unstopCandidates(table: TableState, step: UnstopInstruction, sourceId: string, leftPresent: string[] = []): CardInstance[] {
  const group = step.present ? orderCardsOf(table).find((o) => o.instance.id === sourceId)?.group : undefined;
  // Andro (#3052): a source the order's cost took out of play reads the cards present with him as it did (`leftPresent`).
  const present = step.present ? new Set(group ? group.map((c) => c.id) : leftPresent) : null;
  // `atMissions` (#2402, Homeward Bound): only the personnel at a mission of that quadrant and type.
  const at = step.atMissions ? new Set(personnelAtMissions(table, step.atMissions)) : null;
  return personnelCandidateGroups(table, true)
    .flatMap((g) => g.cards.map((c) => c.card))
    .filter(
      (c) => c.id !== sourceId && (!present || present.has(c.id)) && (!at || at.has(c.id)) && downloadTakes({ test: step.test }, c.card),
    );
}

/** The ids of the personnel in the away teams and the crews at the missions that pass `at` (#2402), in slot order. */
function personnelAtMissions(table: TableState, at: NonNullable<ShipRowTo['at']>): string[] {
  const ids = (cards: CardInstance[]) => cards.filter((c) => typeOf(c) === 'personnel').map((c) => c.id);
  return table.missions.flatMap((slot) =>
    slot.mission && missionPasses(slot.mission.card, at) ? [...ids(slot.awayTeam), ...slot.ships.flatMap((sh) => ids(sh.crew ?? []))] : [],
  );
}

/**
 * The points of a score step on this table (#2402): none while a step of `ifCommandsMission` finds no mission of that
 * type among the player's, Homeward Bound's "if you command a planet mission, lose 5 points". A step of `perPersonnelOf`
 * (#2461, One With the Borg) scores its points for each unstopped personnel of the selector's cards: a stopped one meets
 * no "for each … you command" (#1751). A step of `perCompletedMission` (#2869, Telari) scores its points for each
 * completed mission of the player's. `used` is the trigger entry the selector reads (`selectedCardsOf`).
 */
export function scoreStepPoints(
  table: TableState,
  step: Pick<ScoreInstruction, 'points' | 'ifCommandsMission' | 'perPersonnelOf' | 'perCompletedMission'>,
  used?: RecordEntry,
): number {
  // Telari (#2869): for each completed mission of the player's.
  if (step.perCompletedMission) return step.points * completedMissionSlots(table).length;
  if (step.perPersonnelOf) {
    const counted = selectedCardsOf(step.perPersonnelOf, used, table).filter((id) => {
      const c = findInstanceAnywhere(table, id)?.instance;
      return !!c && !c.stopped && String(c.card?.type ?? '').toLowerCase() === 'personnel';
    });
    return step.points * counted.length;
  }
  return !step.ifCommandsMission ||
    table.missions.some((slot) => !!slot.mission && missionPasses(slot.mission.card, { missionType: step.ifCommandsMission }))
    ? step.points
    : 0;
}

/**
 * The personnel a trigger's `unstop` stage may pick from (#2197), read when the use is taken, before its cost moves
 * the source: with `at: 'eventMission'`, every personnel at the mission `missionIndex`, of its away team and its crews; with
 * `present`, the away team or the crew the source `sourceId` stands in, "present" as Other Important Rules › Present
 * (p. 13) reads it: "If a card is aboard a ship, it is present with any other personnel and equipment aboard the same
 * ship." With `at: 'eventSubjectsPresent'` (#2643), the away teams and the crews of the event's cards `subjects`, less
 * those cards. With `at: 'eventStoppedDuringAttempt'` (#2671), the personnel the attempt-end event names as stopped
 * during the attempt, `stoppedDuring`, wherever they are now. With `at: 'eventInvolved'` (#3070), the personnel and
 * the ships the event names as involved, `involved`. Undefined for a step with none of them.
 */
export function triggerUnstopScopeOf(
  table: TableState,
  step: UnstopInstruction,
  missionIndex: number | undefined,
  sourceId: string | undefined,
  subjects: string[] = [],
  stoppedDuring: string[] = [],
  involved: string[] = [],
): string[] | undefined {
  if (step.at === 'eventInvolved') return [...involved];
  if (step.at === 'eventStoppedDuringAttempt') return [...stoppedDuring];
  const ids = (cards: CardInstance[]) => cards.filter((c) => typeOf(c) === 'personnel').map((c) => c.id);
  const groups = table.missions.flatMap((slot) => [slot.awayTeam, ...slot.ships.map((sh) => sh.crew ?? [])]);
  if (step.at === 'eventSubjectsPresent') {
    const named = new Set(subjects);
    return groups.filter((g) => g.some((c) => named.has(c.id))).flatMap((g) => ids(g).filter((id) => !named.has(id)));
  }
  if (step.at === 'eventMission') {
    const slot = missionIndex !== undefined ? table.missions[missionIndex] : undefined;
    return slot ? [...ids(slot.awayTeam), ...slot.ships.flatMap((sh) => ids(sh.crew ?? []))] : [];
  }
  if (!step.present) return undefined;
  const group = groups.find((g) => g.some((c) => c.id === sourceId));
  return group ? ids(group) : [];
}

/**
 * The stopped personnel of a trigger's `unstop` stage (#2197): those of `scope` that pass the step's tests; the stopped
 * ships too for `at: 'eventInvolved'` (#3070), "your personnel and ships involved".
 */
export function scopedUnstopCandidates(table: TableState, step: UnstopInstruction, scope: string[] | undefined): CardInstance[] {
  const within = scope ? new Set(scope) : null;
  const ships = step.at === 'eventInvolved' ? table.missions.flatMap((slot) => slot.ships).filter((sh) => sh.stopped) : [];
  return [...ships, ...personnelCandidateGroups(table, true).flatMap((g) => g.cards.map((c) => c.card))].filter(
    (c) =>
      (!within || within.has(c.id)) &&
      (downloadTakes({ test: step.test }, c.card) || (!!step.pairedWith && downloadTakes({ test: step.pairedWith.test }, c.card))),
  );
}

/**
 * The dilemmas the `pickedDilemma` selector of `removeFromGame` may take (#2013, Borg Nanoprobes): the dilemmas of the core, then those placed
 * on a mission card of any slot, with no card placed on them. A dilemma under a mission is beneath it, not on it.
 */
export function removableDilemmasOf(
  table: TableState,
  of: Omit<Extract<RemoveOf, { kind: 'pickedDilemma' }>, 'kind'> = {},
): CardInstance[] {
  // `pileTop` (#3090, Spock Science Officer): the top cards of the table's dilemma pile, the bot's in a bot game.
  if (of.pileTop !== undefined) return table.dilemmaPile.slice(0, of.pileTop);
  const free = (c: CardInstance) => typeOf(c) === 'dilemma' && !c.placedOn?.length;
  // `onMission` (#3053): a dilemma of the test placed on a mission card, whether cards are on it or not.
  const { onMission } = of;
  if (onMission)
    return table.missions.flatMap((s) =>
      (s.mission?.placedOn ?? []).filter((c) => typeOf(c) === 'dilemma' && downloadTakes({ test: onMission.test }, c.card)),
    );
  // `inCore` (#2402, Old Feelings): "a dilemma that has no cards on it in your core", none on a mission card.
  return [...table.core.filter(free), ...(of.inCore ? [] : table.missions.flatMap((s) => (s.mission?.placedOn ?? []).filter(free)))];
}

/** The card a `chooseValue` of a skill reads (#1837): the card placed last on the order's card `sourceId`, or undefined. */
export function chooseSkillCardOf(table: TableState, sourceId: string): CardInstance | undefined {
  const source = findInstanceAnywhere(table, sourceId)?.instance;
  return source?.placedOn?.at(-1);
}

/**
 * The skills a `chooseValue` of a skill offers (#1837): each skill of the card placed last on `sourceId`, as `SKILLS`
 * writes it and in its order, less the step's exclusions. None when nothing is placed on it. With `anySkill` (#2698),
 * every skill of `SKILLS` less the exclusions.
 */
export function chooseSkillOptions(table: TableState, sourceId: string, of: Extract<ChooseValueOf, { kind: 'skill' }>): string[] {
  const exclude = new Set(of.exclude.map((s) => s.toLowerCase()));
  // Benjamin Sisko Outlaw (#3054): the skills of the card's own choice.
  if (of.among) return of.among.map((o) => o.skill).filter((s) => !exclude.has(s.toLowerCase()));
  // A Royal Welcome (#2698): any skill less the exclusions.
  if (of.anySkill) return SKILLS.filter((s) => !exclude.has(s.toLowerCase()));
  const card = chooseSkillCardOf(table, sourceId);
  const skills = String(card?.card?.skills ?? '').toLowerCase();
  return SKILLS.filter((s) => !exclude.has(s.toLowerCase()) && new RegExp(`\\b${s.toLowerCase()}\\b`).test(skills));
}

/**
 * The affiliations a `chooseValue` of an affiliation offers (#2025): each affiliation of which the player commands `min` or
 * more unstopped personnel (`personnelCandidateGroups`: the away teams and the crews, never the brig), each read as play
 * reads it, so the order's own card counts with its kept affiliation. Lowercased as the card data writes them, sorted.
 */
export function chooseAffiliationOptions(table: TableState, of: Extract<ChooseValueOf, { kind: 'affiliation' }>): string[] {
  // Sector 21396 Commandeer Prototype (#2823): any affiliation, as the card data writes it.
  if (of.anyOn) return AFFILIATIONS.map((a) => a.value.toLowerCase()).sort();
  const counts = new Map<string, number>();
  for (const { card } of personnelCandidateGroups(table).flatMap((g) => g.cards)) {
    const affiliation = affiliationOf(card);
    if (affiliation) counts.set(affiliation, (counts.get(affiliation) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, n]) => n >= of.min)
    .map(([a]) => a)
    .sort();
}

/**
 * The ship whose crew holds the card `sourceId` (#2019), "this personnel is aboard your ship", or undefined; also the
 * ship a cost step `return` of this card records, for the place of `costShip` after it (#2021, #2347).
 */
export function shipAboardOf(table: TableState, sourceId: string): CardInstance | undefined {
  for (const slot of table.missions) for (const ship of slot.ships) if ((ship.crew ?? []).some((c) => c.id === sourceId)) return ship;
  return undefined;
}

/**
 * The ships a `removeDamage` step reads (#2019, #2188): with `from: 'yourShipsHere'`, the ships on the ship row of the
 * mission `sourceId` (Tellarite Cargo Lane's "one of your ships here"); otherwise the card `sourceId` itself when it is
 * a ship on a ship row (the removal of damage at a headquarters), or the ship it is aboard. None when it is neither.
 */
export function removeDamageShipsOf(
  table: TableState,
  sourceId: string,
  step: Pick<RemoveDamageInstruction, 'from' | 'ship'> = {},
): CardInstance[] {
  if (step.from === 'yourShipsHere') return table.missions.find((slot) => slot.mission?.id === sourceId)?.ships ?? [];
  // Emergency Repairs (#2623): each ship of the selector, the player's pick.
  if (step.ship) return yourShipCandidates(table, step.ship);
  const ship = table.missions.flatMap((slot) => slot.ships).find((sh) => sh.id === sourceId) ?? shipAboardOf(table, sourceId);
  return ship ? [ship] : [];
}

/**
 * The cards a `removeDamage` step offers (#2019): the Damage cards (`isDamageCard`) placed on the ships it reads
 * (`removeDamageShipsOf`). None when there is no such ship, or no Damage card on one.
 */
export function removeDamageCandidates(
  table: TableState,
  sourceId: string,
  step: Pick<RemoveDamageInstruction, 'from' | 'ship'> = {},
): CardInstance[] {
  return removeDamageShipsOf(table, sourceId, step).flatMap((ship) => (ship.placedOn ?? []).filter((c) => isDamageCard(c.card)));
}

/**
 * The names a `nameCard` step of the `commandedPersonnel` kind offers (#2024, Roger Korby): the card title of each
 * personnel the player commands, stopped or not, never the brig, that passes the test and has no species of
 * `notSpecies`, sorted, each once. With `present` (#3054), only those of the away team or crew of the card `sourceId`,
 * stopped or not. A `dilemma` step offers every dilemma title (`nameableDilemmaTitles`) and reads none here.
 */
export function nameCardTitles(table: TableState, of: Extract<NameCardOf, { kind: 'commandedPersonnel' }>, sourceId?: string): string[] {
  const not = (of.notSpecies ?? []).map((s) => s.toLowerCase());
  const groups = personnelCandidateGroups(table).concat(personnelCandidateGroups(table, true));
  // The stopped and the unstopped personnel of one away team or crew share its key.
  const present = new Set(groups.filter((g) => g.cards.some((c) => c.id === sourceId)).map((g) => g.key));
  const titles = groups
    .filter((g) => !of.present || present.has(g.key))
    .flatMap((g) => g.cards.map((c) => c.card))
    .filter((c) => downloadTakes({ test: of.test }, c.card))
    .filter((c) => {
      const species = String(c.card?.species ?? '').toLowerCase();
      return !not.some((s) => new RegExp(`\\b${s}\\b`).test(species));
    })
    .map((c) => rowPrintedCardTitleOf(c.card));
  return Array.from(new Set(titles.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

/**
 * The events a destroy of the events in play may take (#2014, #2347, `DestroyOf` `eventsInPlay`): the events in play, those of the core first and then those
 * placed on each mission card in slot order. Never a card that is not in play (`notInPlay`), and the order's own
 * card is one when it is an event in the core. With `test` (#2282), only the events that pass it.
 */
export function destroyEventCandidates(table: TableState, test?: DownloadTest[]): CardInstance[] {
  const events = (cards: CardInstance[]) =>
    cards.filter((c) => !c.notInPlay && typeOf(c) === 'event' && (!test || downloadTakes({ test }, c.card)));
  return [...events(table.core), ...table.missions.flatMap((slot) => events(slot.mission?.placedOn ?? []))];
}

/**
 * Where a card in play of a destroy, a removal of a dilemma or a removal of damage is (#2383), for the line under it in
 * the carousel: "in your core", or "on" the mission card or the ship it is placed on. Undefined anywhere else.
 */
export function inPlayPlaceOf(table: TableState, id: string): string | undefined {
  if (table.core.some((c) => c.id === id)) return 'in your core';
  for (const slot of table.missions) {
    if (slot.mission && (slot.mission.placedOn ?? []).some((c) => c.id === id)) return `on ${cardDisplayName(slot.mission.card)}`;
    const ship = slot.ships.find((sh) => (sh.placedOn ?? []).some((c) => c.id === id));
    if (ship) return `on ${cardDisplayName(ship.card)}`;
  }
  return undefined;
}

const lower = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .toLowerCase();

/**
 * The mission slots a place to a ship row (#2021, #2347, `PlaceTo` `shipRow`) may put the ship `shipId` at, in slot
 * order: each slot with a mission card that passes the destination's test, never the slot the ship is at. None when
 * the ship is not on a ship row.
 */
/**
 * The ships a `yourShip` selector may take (#2559, Exceed Engine Output's "your ship with your Engineer aboard"): each
 * ship on a ship row that passes `test`, with a personnel of its crew that passes `crewTest`, and with `commanderAboard`
 * (#2624, Full Throttle's "your ship with its corresponding Commander aboard") its Commander in its crew, stopped or
 * not, and with `atMissionTitled` (#2612, Transwarp Conduit) only at a mission of one of those card titles, and with
 * `notAtAttemptedMission` (#2674, Warp Speed Transfer) only at a mission other than the attempted one, in slot order.
 * With `onCoreCardTitled` (#2738, Silent Strike) the staffed ships placed on the core's cards of that title instead.
 */
export const yourShipCandidates = (table: TableState, of: YourShipOf): CardInstance[] =>
  of.onCoreCardTitled !== undefined
    ? shipsOnCoreCards(table, of.onCoreCardTitled).filter((ship) => isStaffed(ship, table))
    : shipRowCandidates(table, of);

/** The ships placed on the core's cards of the card title `title`, lower case (#2738), in core order. */
const shipsOnCoreCards = (table: TableState, title: string): CardInstance[] =>
  table.core.flatMap((c) => (c.card && rowCardTitleOf(c.card) === title ? (c.placedOn ?? []).filter((p) => typeOf(p) === 'ship') : []));

const shipRowCandidates = (table: TableState, of: YourShipOf): CardInstance[] =>
  table.missions.flatMap((slot, i) =>
    !yourShipMissionTakes(slot.mission?.card, of) || (of.notAtAttemptedMission && (!table.attempt || table.attempt.missionIndex === i))
      ? []
      : slot.ships.filter((ship) => {
          const { test, crewTest } = of;
          const crew = (ship.crew ?? []).filter((p) => typeOf(p) === 'personnel');
          return (
            (!test || downloadTakes({ test }, ship.card)) &&
            (!crewTest || crew.some((p) => downloadTakes({ test: crewTest }, p.card))) &&
            (!of.commanderAboard ||
              crew.some((p) => isCommanderOf(String(cardAboard(p, ship).card?.keywords ?? ''), rowCardTitleOf(ship.card)))) &&
            // Enduring Love (#2623): a stopped ship, or one with no personnel aboard.
            (!of.stoppedOrUnstaffed || !!ship.stopped || crew.length === 0)
          );
        }),
  );

/**
 * Whether a `yourShip` selector takes a ship at the mission card `card`: of one of `atMissionTitled`'s card titles
 * (#2612), of the type `atMissionType` and of the printed span `atMissionMinSpan` or more (#2623).
 */
function yourShipMissionTakes(card: Record<string, unknown> | null | undefined, of: YourShipOf): boolean {
  if (of.atMissionTitled && !(card && of.atMissionTitled.includes(rowCardTitleOf(card)))) return false;
  if (of.atMissionType && !missionPasses(card, { missionType: of.atMissionType })) return false;
  return of.atMissionMinSpan === undefined || (!!card && (Number(card.span) || 0) >= of.atMissionMinSpan);
}

/** Each ship on the player's ship rows that passes `test` (#2624, Hidden Resource's "each of your [Baj] ships"). */
export const commandedShipsOf = (table: TableState, test: DownloadTest[]): CardInstance[] =>
  table.missions.flatMap((slot) => slot.ships.filter((ship) => downloadTakes({ test }, ship.card)));

// The away team or the crew that holds the card `id`, every card of it; none when it is in neither.
const groupHolding = (table: TableState, id: string | undefined): CardInstance[] =>
  id === undefined
    ? []
    : (table.missions.flatMap((m) => [m.awayTeam, ...m.ships.map((sh) => sh.crew ?? [])]).find((g) => g.some((c) => c.id === id)) ?? []);

/**
 * The unstopped personnel that pass `test` in the away team or crew of the card `id`, that card too (#3051, a
 * `personnelPresent` `ShownCount`): "your Changelings present". None when the card is in neither.
 */
export const presentPersonnelCount = (table: TableState, id: string | undefined, test: DownloadTest[]): number =>
  groupHolding(table, id).filter((c) => !c.stopped && typeOf(c) === 'personnel' && downloadTakes({ test }, c.card)).length;

/**
 * The first slot of the player's mission of the card title `title`, any subtitle, or -1 with none (#2868, Ferengi
 * Computer's "beneath your {Ferenginar}"). "When you name a card, you do so by card title only" (Glossary › naming
 * cards, p. 18).
 */
export const missionSlotTitled = (table: TableState, title: string): number =>
  table.missions.findIndex((m) => !!m.mission?.card && rowCardTitleOf(m.mission.card) === title.toLowerCase());

/** The player's own cards beneath the player's missions of the card title `title` (#2624), in slot order. */
export const beneathMissionCards = (table: TableState, title: string): CardInstance[] =>
  table.missions.flatMap((slot) =>
    slot.mission?.card && rowCardTitleOf(slot.mission.card) === title.toLowerCase()
      ? slot.underMission.filter((c) => ownerOf(c) === 'player')
      : [],
  );

export function placeShipMissionsOf(table: TableState, to: ShipRowTo, shipId: string | undefined): number[] {
  const at = table.missions.findIndex((s) => s.ships.some((c) => c.id === shipId));
  // A ship on a core card (#2738, Silent Strike's "Take your staffed ship off Engage Cloak to place it") is at no mission.
  const onCore = at === -1 && table.core.some((c) => (c.placedOn ?? []).some((p) => p.id === shipId && typeOf(p) === 'ship'));
  if (at === -1 && !onCore) return [];
  // Warp Speed Transfer (#2674): the attempted mission alone, none with no attempt.
  const attempted = to.attempted ? table.attempt?.missionIndex : undefined;
  if (to.attempted && attempted === undefined) return [];
  // A place "at your [HQ] mission" (#2863) may go to a mission whose card says "that ship may be placed here instead":
  // Caretaker's Array Protect Ocampa; and (#2959) to a mission the ship's own text names, U.S.S. Relativity's "you may
  // place it at your [Fed] space mission".
  const view = to.at?.missionType === 'headquarters' ? tableViewOf(table) : null;
  const placed =
    view && shipId !== undefined
      ? (shipOnRow(view, shipId)?.ship ?? view.core.flatMap((c) => c.placedOn).find((c) => c.id === shipId))
      : null;
  const instead = view ? headquartersPlacementMissionsOf(view, 'ship', placed) : [];
  return table.missions.flatMap((slot, i) =>
    i !== at &&
    slot.mission &&
    (attempted === undefined || i === attempted) &&
    !(to.notHeadquarters && isHeadquarters(slot.mission.card ?? null)) &&
    (missionPasses(slot.mission.card, to.at ?? {}) || instead.includes(i))
      ? [i]
      : [],
  );
}

/** The slot a ship, a personnel or an equipment is at, on the ship row, aboard or in the away team; undefined for none. */
export const missionOfCard = (table: TableState, id: string): number | undefined => {
  const at = (c: CardInstance) => c.id === id;
  const slot = table.missions.findIndex((m) => m.awayTeam.some(at) || m.ships.some((s) => at(s) || (s.crew ?? []).some(at)));
  return slot >= 0 ? slot : undefined;
};

/**
 * The mission slots a place beneath a picked mission (#2491, `PlaceTo` `beneathPickedMission`) may put its cards
 * beneath, in slot order: each slot with a mission card, with `notHeadquarters` never a headquarters mission, with
 * `missionType` (#2548) only a mission of that type, and with `attempted` (#2621) only the attempted mission. Every such
 * place puts dilemmas, so never a mission whose card says "Dilemmas cannot be placed beneath this mission" (#2863,
 * Ferenginar Financial Hub, `beneathRulesOf`). With `minPoints` (#2841), only a mission worth that many points or more
 * on the view. With `here` (#2841), only the mission the card `sourceId` is at, or (#3062, Delta Pavonis Secure
 * Expansion's "beneath this mission") the mission that card is.
 */
export const placeBeneathMissionsOf = (table: TableState, to: BeneathPickedMissionTo, sourceId?: string): number[] => {
  const slotOf = (id: string) => {
    const i = table.missions.findIndex((m) => m.mission?.id === id);
    return i >= 0 ? i : missionOfCard(table, id);
  };
  const here = to.here && sourceId !== undefined ? slotOf(sourceId) : undefined;
  const points = to.minPoints === undefined ? null : tableViewOf(table).missions.map((m) => m.points);
  return table.missions.flatMap((slot, i) =>
    slot.mission &&
    !beneathRulesOf(slot.mission.card).noDilemmas &&
    (!to.attempted || table.attempt?.missionIndex === i) &&
    (!to.here || here === i) &&
    !(to.notHeadquarters && isHeadquarters(slot.mission.card ?? null)) &&
    (!to.missionType || missionPasses(slot.mission.card, { missionType: to.missionType })) &&
    (!points || (points[i] ?? 0) >= to.minPoints!)
      ? [i]
      : [],
  );
};

/** Whether a mission card has the quadrant letter and the type of `at` (#2021, #2402); any when `at` names neither. */
function missionPasses(card: Record<string, unknown> | null | undefined, at: NonNullable<ShipRowTo['at']>): boolean {
  if (!card) return false;
  if (at.quadrant && lower(card.quadrant) !== at.quadrant) return false;
  // The card data's mission type is `S`, `P` or `H`.
  return !at.missionType || lower(card.missiontype ?? card.mission) === at.missionType[0];
}

/** The slots of the player's completed missions (#2026, Krim's "your completed mission"), in slot order. */
export const completedMissionSlots = (table: TableState): number[] =>
  table.missions.flatMap((slot, i) => (slot.completed === true && slot.mission ? [i] : []));

/** The cards of the dilemma pile with the dilemma title `name` (#2026), compared by title only (Glossary › naming cards, p. 18). */
export const namedDilemmaCopies = (table: TableState, name: string): CardInstance[] =>
  table.dilemmaPile.filter((c) => dilemmaTitleOf(c.card) === name);

const isPlanetSlot = (slot: TableState['missions'][number]): boolean => {
  const card = slot.mission?.card as Record<string, unknown> | undefined;
  return !!card && lower(card.missiontype ?? card.mission) === 'p';
};

/** The player's completed planet missions (#2308): the count of Joachim's "equal to the number of your completed planet missions". */
export const completedPlanetMissionCount = (table: TableState): number =>
  table.missions.filter((slot) => slot.completed === true && isPlanetSlot(slot)).length;

/**
 * The cards of `cards` whose dilemma title is the title of a dilemma beneath any of the player's planet missions,
 * completed or not (#2026, #2308): Joachim's "each revealed dilemma that has a copy beneath your planet mission".
 */
export function withCopyBeneathPlanetMission(table: TableState, cards: CardInstance[]): CardInstance[] {
  const beneath = new Set(
    table.missions
      .filter(isPlanetSlot)
      .flatMap((slot) => slot.underMission.filter((c) => typeOf(c) === 'dilemma').map((c) => dilemmaTitleOf(c.card))),
  );
  return cards.filter((c) => beneath.has(dilemmaTitleOf(c.card)));
}

/**
 * What Joachim's order reveals and removes (#2026): the top cards of the dilemma pile, one for each of the player's
 * completed planet missions, and those of them whose dilemma title is the title of a dilemma beneath any of the
 * player's planet missions, completed or not.
 */
export function revealedDilemmasOf(table: TableState): { revealed: CardInstance[]; removed: CardInstance[] } {
  const revealed = table.dilemmaPile.slice(0, completedPlanetMissionCount(table));
  return { revealed, removed: withCopyBeneathPlanetMission(table, revealed) };
}
