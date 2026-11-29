// The order models of the practice table (#1866): what the table automates of an "Order - …" clause, an action
// the player takes in the orders segment from a card of theirs on the table. One row per order, by whole title
// (`cardTitleOf`), so a card with several orders (Optimism) has a row for each one modelled, `index` its place
// among the card's orders. A row is the order's text, a cost (what the text puts before "to"), a condition, a
// limit and a list of effect steps (`src/lib/effectSteps.ts`, #1863).
//
// The costs of today:
// - `none`: "Order - Place a card from hand on the bottom of your deck."
// - `discardFromHand`: N cards of the hand that pass a test, "Discard a [Car] ship from hand".
// - `stopPersonnel`: one of the player's unstopped personnel that passes a test, "Stop one of your [Fer] personnel";
//   with `present`, only one in the order card's own group, "Stop one of your personnel present" (#1960).
// - `placeThisOnBottom`: the card itself to the bottom of the draw deck, "Place this personnel on the bottom of his
//   owner's deck".
// - `placeFromHandOnBottom`: N cards of the hand, never the order's own card, to the bottom of the draw deck one
//   after another in the order picked, the last picked at the very bottom, "Place two cards from hand on the bottom
//   of your deck" (#2022). It cannot be paid with fewer than N cards in hand.
// - `placePresentOnBottom`: one card of a type in the card's own group (its away team or crew), "Place your
//   equipment present on the bottom of its owner's deck".
// - `placeFromDiscardOnThis`: one card of the discard pile that passes a test, placed on the order's own card,
//   "Place a personnel from your discard pile on this event" (#1837).
// - `placeFromHandOnThis`: one card of the hand that passes a test, placed on the ability's own card, "place a [Fed]
//   card from hand on this event" (#1957). The card comes from outside play, so it is not in play (#1943).
// - `destroyThis`: the card itself to the discard pile, "Destroy this equipment" (#2013), the same move as the core
//   destroy of `CostUseEffect` `'destroy'` and the trigger cost `destroySelf`. It takes no pick.
// - `discardTop`: the top N cards of the draw deck to the discard pile, top first, with no pick, "discard four cards
//   from the top of your deck" (#2012). It cannot be paid with fewer than N cards in the draw deck: "You cannot play
//   these cards unless you pay all of their costs" (Play and Draw Cards › Paying Costs, p. 8).
// - `losePoints`: N points off the score, with no pick, "Lose 5 points" (#2020). It cannot be paid at a score of 0:
//   "If the cost is losing points, you must have points to lose to pay this cost and play the card." (Play and Draw
//   Cards › Paying Costs, p. 8). A score from 1 to N−1 pays it and falls to 0, as `adjustScore` clamps it.
// - `returnThisToHand`: the card itself to the hand, with no pick, "return this personnel to his owner's hand" (#2021).
//   The payment records the ship the card was aboard, if any, for a `placeShip` step after it ("that ship").
// - `discardFromHandChoice`: one of several `discardFromHand` options, each with its own count, test and text,
//   "Discard three non-personnel cards (or two [TN] cards) from hand" (#2016). The player chooses the option, then the
//   cards; an option the hand cannot pay is not offered, and a pick must be all of the chosen option's.
// A cost may also be a list of these parts (#2012), "Place this personnel on the bottom of her owner's deck and
// discard four cards from the top of your deck": they are paid in their order, as one payment and one undo, each on
// the table the parts before it left, so a later part never takes a card an earlier one moved. Each part that takes
// a pick keeps its own pick. The whole payment is refused when any part cannot be paid or changes nothing. A part is
// never itself a list.
// An attempt ability's row (`src/lib/attemptAbilities/`) may carry a cost of this same type, paid the same way.
// Next, for the orders still in the backlog: stop this card, and Krim's cost of several parts.
//
// The condition is shown and never enforced. An order with a `limit` (#1834) is not offered again that turn once
// used that many times.
//
// It imports no React and no reducer.

import { cardTitleOf } from '../cardTitle';
import { indexOf } from '../cards';
import { bottomFromHand, chooseSkill, destroyEvent, removeDilemmaFromGame, discardFromHand, download, draw, DownloadTest, drawUpTo, EffectStage, EffectStep, examineReplace, exchangeWithTop, shuffle, stagesOf } from '../effectSteps';
import type { PlayCondition } from '../playModels';
import { ONCE_EACH_TURN, UseLimit } from '../useLimit';

/** One option of a `discardFromHandChoice` part (#2016): `count` cards of the hand that pass `test`, "two [TN] cards". */
export interface DiscardOption {
  count: number;
  test?: DownloadTest[];
  text: string;
}

export type OrderCostPart =
  | { kind: 'none' }
  | { kind: 'discardFromHand'; count: number; test?: DownloadTest[]; text: string }
  | { kind: 'discardFromHandChoice'; options: DiscardOption[] }
  | { kind: 'stopPersonnel'; test: DownloadTest[]; text: string; present?: true }
  | { kind: 'placeThisOnBottom' }
  | { kind: 'destroyThis' }
  | { kind: 'placeFromHandOnBottom'; count: number; text: string }
  | { kind: 'placePresentOnBottom'; types: string[]; text: string }
  | { kind: 'placeFromDiscardOnThis'; test: DownloadTest[]; text: string }
  | { kind: 'placeFromHandOnThis'; test: DownloadTest[]; text: string }
  | { kind: 'discardTop'; count: number }
  | { kind: 'losePoints'; count: number }
  | { kind: 'returnThisToHand' };

/** A cost: one part, or a list of parts paid in their order (#2012). */
export type OrderCost = OrderCostPart | OrderCostPart[];

export type OrderCostKind = OrderCostPart['kind'];

/** The parts of a cost, in the order they are paid. */
export const costPartsOf = (cost: OrderCost): OrderCostPart[] => (Array.isArray(cost) ? cost : [cost]);

/** An order: the card's title, its place among the card's orders, its text, cost, condition, limit and steps. */
export interface OrderModel {
  /** The title of the card, `cardTitleOf` of its name, the key of the registry. */
  title: string;
  /** Which "Order - " clause of the card's text this is, from 0. */
  index: number;
  /** The order's text, for the panel, without "Order - ". */
  text: string;
  cost: OrderCost;
  condition?: PlayCondition;
  /** "You may do this only once each turn": at most `times` uses each turn (#1834). */
  limit?: UseLimit;
  steps: EffectStep[];
}

const NONE: OrderCost = { kind: 'none' };

export const ORDER_MODELS: OrderModel[] = [
  // "Order - Discard a [Car] ship from hand to draw three cards. You may do this only once each turn."
  {
    title: 'Damar Ambitious Glinn',
    index: 0,
    text: 'Discard a [Car] ship from hand to draw three cards. You may do this only once each turn.',
    cost: { kind: 'discardFromHand', count: 1, test: [{ types: ['ship'], affiliations: ['cardassian'] }], text: 'a [Car] ship' },
    limit: ONCE_EACH_TURN,
    steps: [draw(3)],
  },
  // "Order - Discard a card from hand to download a [Voy] ship. You may do this only once each turn."
  {
    title: 'Finding Our Way',
    index: 0,
    text: 'Discard a card from hand to download a [Voy] ship. You may do this only once each turn.',
    cost: { kind: 'discardFromHand', count: 1, text: 'a card' },
    limit: ONCE_EACH_TURN,
    steps: [download(1, 'a [Voy] ship', [{ types: ['ship'], icons: ['[voy]'] }]), shuffle()],
  },
  // "Order - Place this personnel on the bottom of his owner's deck to download two unique [Bor] personnel."
  {
    title: 'Four of Nine Heuristics Drone',
    index: 0,
    text: "Place this personnel on the bottom of his owner's deck to download two unique [Bor] personnel.",
    cost: { kind: 'placeThisOnBottom' },
    steps: [download(2, 'two unique [Bor] personnel', [{ types: ['personnel'], affiliations: ['borg'], unique: true }]), shuffle()],
  },
  // "Order - Draw a card and then discard a card from hand. You may do this only once each turn."
  {
    title: 'Indebtedness',
    index: 0,
    text: 'Draw a card and then discard a card from hand. You may do this only once each turn.',
    cost: NONE,
    limit: ONCE_EACH_TURN,
    steps: [draw(1), discardFromHand(1)],
  },
  // "Order - Discard a [SF] ship from hand to draw up to two cards. You may do this only once each turn."
  {
    title: 'Henry Archer Trailblazing Engineer',
    index: 0,
    text: 'Discard a [SF] ship from hand to draw up to two cards. You may do this only once each turn.',
    cost: { kind: 'discardFromHand', count: 1, test: [{ types: ['ship'], affiliations: ['starfleet'] }], text: 'a [SF] ship' },
    limit: ONCE_EACH_TURN,
    steps: [drawUpTo(2, false)],
  },
  // "Order - Stop one of your [Fer] personnel to draw a card."
  {
    title: 'Rule of Acquisition #6',
    index: 0,
    text: 'Stop one of your [Fer] personnel to draw a card.',
    cost: { kind: 'stopPersonnel', test: [{ types: ['personnel'], affiliations: ['ferengi'] }], text: 'one of your [Fer] personnel' },
    steps: [draw(1)],
  },
  // "Order - Place your equipment present on the bottom of its owner's deck to draw two cards. You may do this
  // only once each turn."
  {
    title: 'Charles Tucker III Horse Trader',
    index: 0,
    text: "Place your equipment present on the bottom of its owner's deck to draw two cards. You may do this only once each turn.",
    cost: { kind: 'placePresentOnBottom', types: ['equipment'], text: 'your equipment present' },
    limit: ONCE_EACH_TURN,
    steps: [draw(2)],
  },
  // "Order - Place a personnel from your discard pile on this event to add one of their skills (except Acquisition,
  // Intelligence, Law, or Telepathy) to the requirements of each mission in play. This effect lasts until you lose
  // command of this event or this order is executed again." (#1837) The choice is kept on the event; the requirement
  // change is its row in `requirementRules.ts`.
  {
    title: 'Renewal Scroll',
    index: 0,
    text:
      'Place a personnel from your discard pile on this event to add one of their skills (except Acquisition, Intelligence, Law, or Telepathy) to the requirements of each mission in play. This effect lasts until you lose command of this event or this order is executed again.',
    cost: { kind: 'placeFromDiscardOnThis', test: [{ types: ['personnel'] }], text: 'a personnel from your discard pile' },
    steps: [chooseSkill(['Acquisition', 'Intelligence', 'Law', 'Telepathy'])],
  },
  // Optimism's first order of three: "Order - Place a card from hand on the bottom of your deck."
  {
    title: 'Optimism',
    index: 0,
    text: 'Place a card from hand on the bottom of your deck.',
    cost: NONE,
    steps: [bottomFromHand(1)],
  },
  // "Order - Discard a card titled {The Doctor} or Revised Doctor from hand to download an interrupt." (#1960) The
  // title test matches a persona by prefix, so "The Doctor Emergency Medical Hologram" passes "the doctor".
  {
    title: 'Revised Doctor Mass Murderer',
    index: 0,
    text: 'Discard a card titled {The Doctor} or Revised Doctor from hand to download an interrupt.',
    cost: { kind: 'discardFromHand', count: 1, test: [{ titles: ['the doctor', 'revised doctor'] }], text: 'a card titled {The Doctor} or Revised Doctor' },
    steps: [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
  },
  // "Order - Discard a Decay event from hand to download an non-Decay event or interrupt. You may do this only once
  // each turn." (#1960) The card data writes the keyword "Decay: 3.", which `downloadTakes` reads as "decay".
  {
    title: 'Stewart Rivers Patriotic Engineer',
    index: 0,
    text: 'Discard a Decay event from hand to download an non-Decay event or interrupt. You may do this only once each turn.',
    cost: { kind: 'discardFromHand', count: 1, test: [{ types: ['event'], keywords: ['decay'] }], text: 'a Decay event' },
    limit: ONCE_EACH_TURN,
    steps: [download(1, 'a non-Decay event or interrupt', [{ types: ['event', 'interrupt'], notKeywords: ['decay'] }]), shuffle()],
  },
  // "Order - Stop one of your personnel present to draw a card." (#1960) Present: in her away team or crew, she too.
  {
    title: 'Anij Guiding Light',
    index: 0,
    text: 'Stop one of your personnel present to draw a card.',
    cost: { kind: 'stopPersonnel', test: [{ types: ['personnel'] }], text: 'one of your personnel present', present: true },
    steps: [draw(1)],
  },
  // Seven's first order of two: "Order - Examine the top two cards of your deck. Replace those cards in any order."
  // (#2017) Nothing is taken; the cards go back on top in the player's order.
  {
    title: 'Seven of Nine Efficient Analyst',
    index: 0,
    text: 'Examine the top two cards of your deck. Replace those cards in any order.',
    cost: NONE,
    steps: [examineReplace(2, 'topOrdered')],
  },
  // Her second order: "Order - Exchange a card in hand with the top card of your deck." (#2023) No cost; with an empty
  // hand or draw deck it runs with no effect.
  {
    title: 'Seven of Nine Efficient Analyst',
    index: 1,
    text: 'Exchange a card in hand with the top card of your deck.',
    cost: NONE,
    steps: [exchangeWithTop()],
  },
  // "Order - Stop your [Bor] personnel to examine the top card of your deck, then place it on the top or bottom of
  // your deck." (#2017) The text names no place, so any unstopped [Bor] personnel of the player pays it.
  {
    title: 'Foresight',
    index: 0,
    text: 'Stop your [Bor] personnel to examine the top card of your deck, then place it on the top or bottom of your deck.',
    cost: { kind: 'stopPersonnel', test: [{ types: ['personnel'], affiliations: ['borg'] }], text: 'one of your [Bor] personnel' },
    steps: [examineReplace(1, 'topOrBottom')],
  },
  // "Order - Destroy this equipment to choose a dilemma with no cards on it in your core or on your mission and remove
  // it from the game." (#2013) "Your mission" is any mission of the player's, not only the one where the equipment
  // stands: the Glossary defines "this mission" by location (p. 19), and the text says "your". Its other clauses, the
  // play discount and the prevention of a lost command, are not modelled.
  {
    title: 'Borg Nanoprobes',
    index: 0,
    text: 'Destroy this equipment to choose a dilemma with no cards on it in your core or on your mission and remove it from the game.',
    cost: { kind: 'destroyThis' },
    steps: [removeDilemmaFromGame()],
  },
  // "Order - Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event." (#2016) A hand
  // holds no dilemma or mission, so the non-personnel cards are its ships, equipment, events and interrupts. His
  // "when you play" clause is not modelled.
  {
    title: 'Dukat Cardassian Representative',
    index: 0,
    text: 'Discard three non-personnel cards (or two [TN] cards) from hand to destroy an event.',
    cost: {
      kind: 'discardFromHandChoice',
      options: [
        { count: 3, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'three non-personnel cards' },
        { count: 2, test: [{ icons: ['[tn]'] }], text: 'two [TN] cards' },
      ],
    },
    steps: [destroyEvent()],
  },
  // The definitions' rows (#1997). Read by title in `index` order, which `defineCard` numbers; `availableOrdersOf`
  // orders by the cards on the table: order across titles does not matter.
  ...indexOf('order'),
];

const BY_TITLE = new Map<string, OrderModel[]>();
for (const m of ORDER_MODELS) {
  const key = m.title.toLowerCase();
  BY_TITLE.set(key, [...(BY_TITLE.get(key) ?? []), m]);
}

/** The orders of a card, by its name or title, in the order of its text. */
export const orderModelsOf = (name: string): OrderModel[] => BY_TITLE.get(cardTitleOf(name).toLowerCase()) ?? [];

/** The order `index` of a card, or undefined. */
export const orderModelOf = (name: string, index: number): OrderModel | undefined => orderModelsOf(name).find((m) => m.index === index);

/** The stages of an order's steps, with the options its `chooseOne` steps picked so far (#2018). */
export const orderStagesOf = (model: OrderModel, choices: number[] = []): EffectStage[] => stagesOf(model.steps, choices);

/** Whether the part asks the player for cards: a discard, a personnel to stop, a card present to place. */
export const partNeedsPick = (part: OrderCostPart): boolean =>
  part.kind === 'discardFromHand' ||
  part.kind === 'discardFromHandChoice' ||
  part.kind === 'stopPersonnel' ||
  part.kind === 'placeFromHandOnBottom' ||
  part.kind === 'placePresentOnBottom' ||
  part.kind === 'placeFromDiscardOnThis' ||
  part.kind === 'placeFromHandOnThis';

/** The parts of a cost that ask the player for cards, in the order they are paid. */
export const pickPartsOf = (cost: OrderCost): OrderCostPart[] => costPartsOf(cost).filter(partNeedsPick);

/** Whether the cost asks the player for cards: whether any of its parts does. */
export const costNeedsPick = (cost: OrderCost): boolean => pickPartsOf(cost).length > 0;

/** The options of a part (#2016): a `discardFromHandChoice` part's, none for any other part. */
export const costOptionsOf = (part: OrderCostPart): DiscardOption[] => (part.kind === 'discardFromHandChoice' ? part.options : []);

/** How many cards the part's pick takes; for a part with options, the option `option`'s count, 0 with none chosen. */
export const costPickCount = (part: OrderCostPart, option?: number): number =>
  part.kind === 'discardFromHand' || part.kind === 'placeFromHandOnBottom'
    ? part.count
    : part.kind === 'discardFromHandChoice'
      ? (option === undefined ? undefined : part.options[option])?.count ?? 0
      : partNeedsPick(part)
        ? 1
        : 0;
