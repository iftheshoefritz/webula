// The card definitions of CC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { defineCard, type CardDefinition } from './model';
import { discardACard } from '../playModels/rows';
import { ordered, whenPlayed } from './effectAbilities';
import { selfGain } from './modifierAbilities';
import { beginDiscardKeepingAnyHand, flipDilemmaPile, shuffle } from '../effectSteps';

export const CC: CardDefinition[] = [
  defineCard('Yassim Vocal Martyr', [whenPlayed('When you play this personnel, discard a card from hand.', discardACard())]),
  defineCard('Scout Drone', [
    selfGain('While this personnel is attempting an [AQ] mission, he is attributes +1.', {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      mission: { quadrant: 'a' },
    }),
  ]),
  defineCard('Seven of Nine Ideal Candidate', [
    selfGain('While this personnel is attempting a mission worth 50 or more points, she is Cunning +2 and gains Exobiology.', {
      span: 'attemptingMission',
      attrs: { cunning: 2 },
      skills: ['Exobiology'],
      mission: { minPoints: 50 },
    }),
  ]),
  defineCard('Quick Trip', [
    // An interrupt of three orders (#2640), each used from the hand in the orders segment, its use playing it (Rulebook
    // v4, 2. Execute Orders, p. 10: "This includes playing interrupts"). None has a cost.
    // The first: the turn moves to the Discard Excess Cards segment, and the hand limit is lifted until the end of the
    // turn, so no discard is asked for (Discard Excess Cards, p. 13: "If you have more than seven cards in your hand,
    // you must choose and discard cards until you have only seven. … Once you have done these things, your turn ends.").
    ordered({
      text: 'Begin your Discard Excess Cards segment (you may keep any number of cards in hand).',
      cost: [],
      steps: [beginDiscardKeepingAnyHand()],
    }),
    // The second: "a dilemma pile" is either player's, so it is offered in a bot game, where the table's pile is the
    // bot's, and in a game of one player, where it is the player's own.
    ordered({ text: 'Flip a dilemma pile.', cost: [], steps: [flipDilemmaPile()] }),
    // The third: "any player's deck" is modelled for the player's own deck only. The bot has no deck (#2443).
    ordered({ text: "Shuffle any player's deck.", cost: [], steps: [shuffle()] }),
  ]),
];
