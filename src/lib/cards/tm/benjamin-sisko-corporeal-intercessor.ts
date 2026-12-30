import { unrevealedToStackBottom } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Benjamin Sisko Corporeal Intercessor', [
  // Step 3.b of a bot attempt (#2186). A Prophet card is a card with the keyword Prophet. The dilemma moved to the
  // bottom of the stack is about to be revealed again once it is on top, and the per-dilemma limit stops a second
  // move of it, also with one card in the stack (the owner's answer on #2186).
  triggered(
    { when: 'dilemma.aboutToReveal' },
    triggerRow(
      'When a dilemma is about to be revealed, if this personnel is attempting a mission, you may stop him and discard a Prophet card from hand to place that dilemma on the bottom of the dilemma stack.',
      'self',
      { kind: 'aboutToRevealDilemma', self: true },
      [unrevealedToStackBottom()],
      {
        may: true,
        useCost: [
          { kind: 'stop', of: { kind: 'thisCard' } },
          { kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['prophet'] }], text: 'a Prophet card' } },
        ],
      },
    ),
  ),
]);
