// The card definitions of TV, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { bottomFromHand, chooseOne, destroyEvent, download, draw, examineReplace, exchangeWithTop, fromDiscardToDeck, shuffle } from '../effectSteps';
import { attributes, others, rowAt, when } from '../modifiers/builders';
import { each } from '../modifiers/model';
import { hasAffiliation, hasIcon, hereAt, isPersonnel, printedOf } from '../modifiers/words';
import { ONCE_EACH_TURN } from '../useLimit';
import { missionAbility, missionAttributes } from './missionAbilities';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, ALWAYS, modifier, mustCommand, WHILE } from './modifierAbilities';
import { isNebula, scoreOnCompletion } from '../triggers/titles/completion';
import { playDownload } from '../playModels/rows';
import { ordered, unmodelledOrder, whenPlayed } from './effectAbilities';

export const TV: CardDefinition[] = [
  defineCard('Jadzia Dax Communications Staffer', [
    // A stopped [Pa] personnel counts. The skill is not modelled here.
    modifier(
      'While this personnel is present with three [Pa] personnel, she is attributes +1 and gains Anthropology.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => others(c, (p) => hasIcon(p, 'pa')) >= 3, 1)))
    ),
  ]),
  defineCard('Dukat Pah-Wraith Puppet', [
    // The protection from dilemmas is not modelled here.
    modifier(
      'While you have no cards in your discard pile, this personnel is Cunning +4, Strength +4, and cannot be killed by dilemmas.',
      WHILE,
      rowAt('self', 'self', each(['cunning', 'strength'], when(({ view }) => view.discard.length === 0, 4)))
    ),
  ]),
  defineCard('Korax Instigator', [
    // The others: Korax is not present with himself.
    modifier(
      'This personnel is Strength +1 for each [Pa][Kli] personnel present.',
      ALWAYS,
      rowAt('self', 'self', { strength: (c) => others(c, (p) => hasIcon(p, 'pa') && hasAffiliation(p, 'klingon')) })
    ),
  ]),
  defineCard('Organia Secure Strategic Base', [
    modifier(
      'Each of your [Pa] personnel at this mission is attributes +1.',
      ALWAYS,
      rowAt('mission', 'any', attributes(({ view, slot, target }) => (isPersonnel(target) && hasIcon(target, 'pa') && hereAt(view, slot!.index, target) ? 1 : 0)))
    ),
    missionAttributes('Organia', 'Each of your [Pa] personnel at this mission is attributes +1.'),
  ]),
  defineCard('Hurried Departure', [
    modifier(
      'Plays in your core. When your ship is about to move from a mission that has a span of 4 or more, subtract 3 from the span total required.',
      ABOUT_TO_MOVE,
      rowAt('core', 'move', { span: { reduce: ({ from }) => (printedOf(from, 'span') >= 4 ? 3 : 0) } })
    ),
    scoreOnCompletion(
      'When you complete a Nebula mission, you may destroy this event to score 10 points.',
      'core',
      { where: (event, { view }) => isNebula(view.missions[event.missionIndex]) },
      10,
      { may: true, useCost: { kind: 'destroySelf' } }
    ),
  ]),
  defineCard('Two of Nine Transtator Drone', [
    // The player picks the option once the cost is paid (#2018); only its steps run. The download has no type: any
    // card of the draw deck with a printed cost of 5 or more.
    {
      clause:
        "Order - Place this personnel on the bottom of his owner's deck to choose one: destroy an event; download a card that has a cost of 5 or more; or draw three cards.",
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: "Place this personnel on the bottom of his owner's deck to choose one: destroy an event; download a card that has a cost of 5 or more; or draw three cards.",
          cost: { kind: 'placeThisOnBottom' },
          steps: [
            chooseOne(
              { text: 'destroy an event', steps: [destroyEvent()] },
              { text: 'download a card that has a cost of 5 or more', steps: [download(1, 'a card that has a cost of 5 or more', [{ costAtLeast: 5 }]), shuffle()] },
              { text: 'draw three cards', steps: [draw(3)] }
            ),
          ],
        },
      },
    },
  ]),
  defineCard('U.S.S. Constitution', [mustCommand('ship', 4, '[TOS]')]),
  defineCard('U.S.S. Constellation Dead Hulk', [mustCommand('ship', 4, '[TOS]')]),
  defineCard('U.S.S. Enterprise Beautiful Lady', [mustCommand('ship', 4, '[TOS]')]),
  defineCard('D-7 Battlecruiser', [mustCommand('ship', 2, '[Pa][Kli]')]),
  defineCard('Delta Flyer Innovative Vessel', [
    // The crew of the ship on a ship row cannot attempt (#1917).
    modifier(
      'Personnel aboard this ship cannot attempt missions.',
      ALWAYS,
      rowAt('shipRow', 'crew', { attempt: 'forbid' }, { words: 'personnel aboard this ship cannot attempt missions' })
    ),
  ]),
  // The cost is paid first, so the four cards it discards may be taken (#2015).
  defineCard('Three of Nine Tactician Drone', [
    {
      clause:
        "Order - Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck.",
      is: 'action',
      opens: { order: true },
      model: {
        concern: 'order',
        row: {
          text: "Place this personnel on the bottom of her owner's deck and discard four cards from the top of your deck to take up to four cards from your discard pile and shuffle them into your deck.",
          cost: [{ kind: 'placeThisOnBottom' }, { kind: 'discardTop', count: 4 }],
          steps: [fromDiscardToDeck(4), shuffle()],
        },
      },
    },
  ]),
  defineCard('Earth Lush and Beautiful Home', [
    // Offered after a play of a [TOS] card into Earth's away team or onto Earth's mission card, never into a crew at
    // Earth.
    missionAbility(
      'Earth',
      'When you play a [TOS] card here, you may spend a counter to draw two cards. You may do this only once each turn.',
      { when: 'play.played' },
      { trigger: 'spend', spend: { kind: 'earth', counters: 1, condition: { kind: 'playedHereThisTurn', play: { icon: '[tos]' } }, limit: ONCE_EACH_TURN, steps: [draw(2)] } }
    ),
  ]),
  defineCard('Kumari A Fine Ship', [
    whenPlayed(
      'When you play this ship, you may download a Pursuit card.',
      playDownload('a Pursuit card', { keywords: ['pursuit'] })
    ),
  ]),
  defineCard('Four of Nine Heuristics Drone', [
    // "Order - Place this personnel on the bottom of his owner's deck to download two unique [Bor] personnel."
    ordered({
      text: "Place this personnel on the bottom of his owner's deck to download two unique [Bor] personnel.",
      cost: { kind: 'placeThisOnBottom' },
      steps: [download(2, 'two unique [Bor] personnel', [{ types: ['personnel'], affiliations: ['borg'], unique: true }]), shuffle()],
    }),
  ]),
  defineCard('Optimism', [
    // Optimism's first order of three: "Order - Place a card from hand on the bottom of your deck."
    ordered({
      text: 'Place a card from hand on the bottom of your deck.',
      cost: { kind: 'none' },
      steps: [bottomFromHand(1)],
    }),
    unmodelledOrder('Order - Shuffle your dilemma pile.'),
    unmodelledOrder('Order - Discard a card from hand that has the same title as a unique card you command to draw a card.'),
  ]),
  defineCard('Seven of Nine Efficient Analyst', [
    // Seven's first order of two: "Order - Examine the top two cards of your deck. Replace those cards in any order."
    // (#2017) Nothing is taken; the cards go back on top in the player's order.
    ordered({
      text: 'Examine the top two cards of your deck. Replace those cards in any order.',
      cost: { kind: 'none' },
      steps: [examineReplace(2, 'topOrdered')],
    }),
    // Her second order: "Order - Exchange a card in hand with the top card of your deck." (#2023) No cost; with an empty
    // hand or draw deck it runs with no effect.
    ordered({
      text: 'Exchange a card in hand with the top card of your deck.',
      cost: { kind: 'none' },
      steps: [exchangeWithTop()],
    }),
  ]),
];
