// The card definitions of FBtS, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { mustCommand } from './modifierAbilities';
import { discardACard } from '../playModels/rows';
import { whenPlayed } from './effectAbilities';
import { discardFromHand } from '../effectSteps';
import { usedInAttempt } from './actionAbilities';

export const FBtS: CardDefinition[] = [
  defineCard('Jean-Luc Picard Compassionate Advocate', [mustCommand('personnel', 3, '[Baj]')]),
  defineCard('Damar Martyred Outlaw', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Elim Garak Imposing Patriot', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Niala Intelligence Asset', [
    whenPlayed('When you play this ship, discard two cards from hand.', {
      steps: [discardFromHand(2)],
      text: 'Discard two cards from hand.',
      // The discards picked in the hand arc, on the prompt (#2463).
      prompt: 'inPlace',
    }),
  ]),
  defineCard('The Enemy of My Enemy', [
    // An interrupt of the hand (#2398). Its cost discards the top three cards of the draw deck, all or none (Play and
    // Draw Cards › Paying Costs, p. 8). The player picks the [Car] personnel of the discard pile with the use, among
    // those there before the cost; the copy adds its printed keywords to the target's (`keywordsOf`).
    usedInAttempt({
      text: 'When your [Car] personnel is facing a dilemma, discard the top three cards of your deck to make that personnel gain all skills, attributes, and keywords on a [Car] personnel in your discard pile until the end of the dilemma.',
      label: 'Gain skills, attributes and keywords',
      window: 'facingDilemma',
      source: 'hand',
      who: [{ affiliations: ['cardassian'] }],
      cost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }],
      steps: [
        {
          kind: 'gain',
          target: 'chosenPersonnel',
          of: {
            kind: 'copy',
            from: [
              {
                of: { kind: 'discardPile', test: [{ types: ['personnel'], affiliations: ['cardassian'] }], text: 'a [Car] personnel' },
                take: { all: ['skills', 'attributes', 'keywords'] },
              },
            ],
          },
          until: 'dilemma',
        },
      ],
    }),
  ]),
];
