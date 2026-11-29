// The card definitions of FBtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { mustCommand } from './modifierAbilities';
import { discardACard } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { discardFromHand } from '../effectSteps';

export const FBtS: CardDefinition[
  ] = [defineCard('Jean-Luc Picard Compassionate Advocate', [mustCommand('personnel', 3, '[Baj]')]),
  defineCard('Damar Martyred Outlaw', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Elim Garak Imposing Patriot', [
    whenPlayed(
      'When you play this personnel, discard a card from hand.',
      discardACard()
    ),
  ]),
  defineCard('Niala Intelligence Asset', [
    whenPlayed(
      'When you play this ship, discard two cards from hand.',
      { steps: [discardFromHand(2)], text: 'Discard two cards from hand.' }
    ),
  ]),
];
