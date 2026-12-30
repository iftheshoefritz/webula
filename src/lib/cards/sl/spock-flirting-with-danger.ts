import { revealCards, shuffle, draw } from '../../effectSteps';
import { defineCard } from '../model';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Spock Flirting with Danger', [
  costAction(
    "You may play this personnel at cost +1 to reveal a player's hand and choose a non-ship card to be shuffled into its owner's deck.",
    mayCostModel(1, 'Reveal a hand'),
  ),
  boughtByCost('Then, that player draws a card.', {
    steps: [
      revealCards({ kind: 'hand' }),
      {
        kind: 'place',
        of: { kind: 'fromHand', count: 1, test: [{ notTypes: ['ship'] }], text: 'a non-ship card' },
        to: { kind: 'drawDeckTop' },
      },
      shuffle(),
      draw(1),
    ],
    text: 'Reveal your hand and choose a non-ship card to be shuffled into your deck. Then draw a card.',
  }),
]);
