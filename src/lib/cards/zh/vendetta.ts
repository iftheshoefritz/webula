import { examineReplace, chooseOne } from '../../effectSteps';
import { ordered } from '../effectAbilities';
import { defineCard } from '../model';

export default defineCard('Vendetta', [
  // (#2554) "Order - Stop your Genetically Enhanced personnel to examine the top card of your deck, then place it on
  // the top or bottom of your deck or in your discard pile." The examine takes none and replaces the card on top; the
  // choice then leaves it there, places it on the bottom, or discards it. With an empty deck the order has no effect.
  ordered({
    text: 'Stop your Genetically Enhanced personnel to examine the top card of your deck, then place it on the top or bottom of your deck or in your discard pile.',
    cost: [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], keywords: ['genetically enhanced'] }],
          text: 'your Genetically Enhanced personnel',
        },
      },
    ],
    steps: [
      examineReplace(1, 'topOrdered'),
      chooseOne(
        { text: 'place it on the top of your deck', steps: [] },
        {
          text: 'place it on the bottom of your deck',
          steps: [{ kind: 'place', of: { kind: 'drawDeckTop', count: 1 }, to: { kind: 'drawDeckBottom' } }],
        },
        { text: 'place it in your discard pile', steps: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 1 } }] },
      ),
    ],
  }),
]);
