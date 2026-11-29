// The card definitions of IMD, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { attributes, others, rowAt, shipAttributes, when } from '../modifiers/builders';
import { each } from '../modifiers/model';
import { crewPersonnel, hasIcon, hasKeyword, hasSkill, isPersonnel, printedOf } from '../modifiers/words';
import { defineCard, type CardDefinition } from './model';
import { ALWAYS, modifier, mustCommand, WHILE } from './modifierAbilities';
import { bottomFromHand, discardFromHand, download, drawPersonnelCost, nameCard, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { COST_4_OR_MORE } from '../triggers/titles/turnStart';
import { triggered } from './actionAbilities';
import { ordered, resolvedAs, whenPlayed } from './effectAbilities';

export const IMD: CardDefinition[] = [
  defineCard('Brennan Scott', [
    // The readers floor each value at 0.
    modifier('This personnel is attributes -1 for each card in your hand.', ALWAYS, rowAt('self', 'self', attributes(({ view }) => -view.hand.length))),
  ]),
  defineCard('William T. Riker Battleship First Officer', [
    // Another personnel: Riker is [TNG] with a cost of 4 himself, and is not present with himself.
    modifier(
      'While your [TNG] personnel who has a cost of 4 or more is present, this personnel is attributes +2.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => others(c, (p) => hasIcon(p, 'tng') && printedOf(p, 'cost') >= 4) > 0, 2)))
    ),
  ]),
  defineCard('Nog Bar Owner', [
    modifier('While you have six or more cards in hand, this personnel is attributes +3.', WHILE, rowAt('self', 'self', attributes(when(({ view }) => view.hand.length >= 6, 3)))),
  ]),
  defineCard('Slar Gorn Slave Master', [
    // The others: Slar, [AU], is not present with himself.
    modifier(
      'This personnel is Cunning +1 and Strength +1 for each [AU] personnel present.',
      ALWAYS,
      rowAt('self', 'self', each(['cunning', 'strength'], (c) => others(c, (p) => hasIcon(p, 'au'))))
    ),
  ]),
  defineCard('Worf Defiant Commander', [
    // Worf, cost 4, is +1 himself.
    modifier(
      'Each of your personnel present who has a cost of 4 or more is attributes +1.',
      ALWAYS,
      rowAt('group', 'group', attributes(when(({ target }) => isPersonnel(target) && printedOf(target, 'cost') >= 4, 1)))
    ),
  ]),
  defineCard("Hoshi Sato Captain's Woman", [
    // Hoshi is +1 once, with Leadership or without.
    modifier(
      'While you have no cards in hand, this personnel and each of your Leadership personnel present are attributes +1.',
      WHILE,
      rowAt(
        'group',
        'group',
        attributes(when(({ view, source, target }) => view.hand.length === 0 && isPersonnel(target) && (target.id === source.id || hasSkill(target, 'leadership')), 1))
      )
    ),
  ]),
  defineCard('Malcolm Reed Enthusiastic Major', [
    // He is a MACO himself, and is not present with himself. The skills are not modelled here.
    modifier(
      'While your MACO is present, if you have no cards in hand, this personnel is attributes +1 and gains Leadership and Security.',
      WHILE,
      rowAt('self', 'self', attributes(when((c) => c.view.hand.length === 0 && others(c, (p) => hasKeyword(p, 'maco')) > 0, 1)))
    ),
  ]),
  defineCard("T'Pol Not a Slave", [
    modifier('While you have no cards in hand, this personnel is attributes +1.', WHILE, rowAt('self', 'self', attributes(when(({ view }) => view.hand.length === 0, 1)))),
  ]),
  defineCard('I.S.S. Enterprise Terran Flagship', [
    // Range only.
    modifier(
      'While you have no cards in your hand, this ship is Range +2.',
      WHILE,
      rowAt('self', 'self', { range: ({ view }) => (view.hand.length === 0 ? 2 : 0) })
    ),
    mustCommand('ship', 3, '[AU]'),
  ]),
  defineCard('Wesley Crusher Battleship Helmsman', [
    // Another personnel of the crew: Wesley is [TNG] with a cost of 4 himself. The skills are not modelled here.
    modifier(
      'While your [TNG] personnel who has a cost of 4 or more is present, the ship this personnel is aboard is attributes +1 and this personnel gains Geology and Science.',
      WHILE,
      rowAt(
        'aboard',
        'itsShip',
        shipAttributes(({ source, target }) => (crewPersonnel(target).some((p) => p.id !== source.id && hasIcon(p, 'tng') && printedOf(p, 'cost') >= 4) ? 1 : 0))
      )
    ),
  ]),
  defineCard('Unimatrix Zero', [mustCommand('event', 3, '[Bor]')]),
  defineCard('Defiant Mirror Warship', [mustCommand('ship', 3, '[AU]')]),
  defineCard("I.S.S. Avenger Admiral's Ship", [mustCommand('ship', 3, '[AU]')]),
  defineCard('Watch Dog', [mustCommand('event', 3, '[AU][SF]')]),
  // "Order - Name a dilemma. While this personnel is facing that dilemma, he cannot be killed or stopped. This effect
  // lasts until this order is executed again." (#2024) The order keeps the dilemma title on Data, shown on the card
  // and in the log; the "While …" clause, his protection while he faces that dilemma, is not enforced: it waits for
  // the facing-a-dilemma windows of #2004.
  defineCard('Data From the City of Rateg', [
    {
      clause: 'Order - Name a dilemma.',
      is: 'action',
      opens: { order: true },
      model: { concern: 'order', row: { text: 'Name a dilemma.', cost: { kind: 'none' }, steps: [nameCard({ kind: 'dilemma' })] } },
    },
  ]),
  defineCard('Six of Ten Invalidation Drone', [
    // The discard is the cost of the download: with no such card in hand, the player skips. Its cost -1 is a cost model.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of each of your turns, you may discard a card from hand that has a cost of 4 or more to download a card that has a cost of 4 or more.',
        'table',
        { kind: 'turnStarted' },
        [discardFromHand(1, true, COST_4_OR_MORE), download(1, 'a card that has a cost of 4 or more', COST_4_OR_MORE), shuffle()],
        { may: true }
      )
    ),
  ]),
  defineCard("Keiko O'Brien Botanist", [
    // "… You may reveal a card that has a cost of 4 or more and take it into your hand. …"
    whenPlayed(
      'When you play this personnel, you may examine the top four cards of your deck. You may reveal a card that has a cost of 4 or more and take it into your hand. Place the remaining cards on the bottom of your deck in any order.',
      {
        steps: [{ kind: 'examine', count: 4, take: { kind: 'fixed', count: 1 }, mustTake: false, test: { kind: 'costAtLeast', cost: 4 }, testText: 'a card with a cost of 4 or more', rest: 'bottomOrdered', may: true }],
        text: 'You may examine the top four cards of your deck. You may reveal a card that has a cost of 4 or more and take it into your hand. Place the remaining cards on the bottom of your deck in any order.',
      }
    ),
  ]),
  defineCard('These Are The Voyages', [
    // "Draw a number of cards equal to the cost of one of your personnel, then place three cards from hand
    // on the bottom of your deck in any order. Destroy this event."
    resolvedAs('Draw a number of cards equal to the cost of one of your personnel, then place three cards from hand on the bottom of your deck in any order. Destroy this event.', [drawPersonnelCost(), bottomFromHand(3)]),
  ]),
  defineCard('Revised Doctor Mass Murderer', [
    // "Order - Discard a card titled {The Doctor} or Revised Doctor from hand to download an interrupt." (#1960) The
    // title test matches a persona by prefix, so "The Doctor Emergency Medical Hologram" passes "the doctor".
    ordered({
      text: 'Discard a card titled {The Doctor} or Revised Doctor from hand to download an interrupt.',
      cost: { kind: 'discardFromHand', count: 1, test: [{ titles: ['the doctor', 'revised doctor'] }], text: 'a card titled {The Doctor} or Revised Doctor' },
      steps: [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
    }),
  ]),
];
