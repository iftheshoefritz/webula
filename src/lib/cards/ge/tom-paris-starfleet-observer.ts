import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { chooseOne, draw, fromDiscardToHand } from '../../effectSteps';

export default defineCard('Tom Paris "Starfleet Observer"', [
  // (#2784, part 5c of #2764) A response to his stop by a dilemma, not a prevent: the stop stands, as Shran In
  // Archer's Debt's. Optional; the discard is the use's cost, then the player chooses one of the two effects.
  triggered(
    { when: 'stopped' },
    triggerRow(
      'When this personnel is stopped by a dilemma, you may discard a card from hand to choose one: draw two cards; or take a [Maq] personnel from your discard pile into your hand.',
      'self',
      { kind: 'stopped', self: true, byDilemma: true },
      [
        chooseOne(
          { text: 'draw two cards', steps: [draw(2)] },
          {
            text: 'take a [Maq] personnel from your discard pile into your hand',
            steps: [fromDiscardToHand(1, '[Maq] personnel', [{ types: ['personnel'], icons: ['[maq]'] }])],
          },
        ),
      ],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
]);
