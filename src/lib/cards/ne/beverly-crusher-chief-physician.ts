import { fromDiscardToHand } from '../../effectSteps';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('Beverly Crusher Chief Physician', [
  // (#2784, part 5c of #2764) A response to her stop by a dilemma, not a prevent: the stop stands (Glossary ›
  // stopped, p. 19), as Shran In Archer's Debt's. Optional, "you may" (Glossary › actions › Response actions, p. 15).
  triggered(
    { when: 'stopped' },
    triggerRow(
      'When this personnel is stopped by a dilemma, you may take a [TNG] personnel from your discard pile into hand.',
      'self',
      { kind: 'stopped', self: true, byDilemma: true },
      [fromDiscardToHand(1, '[TNG] personnel', [{ types: ['personnel'], icons: ['[tng]'] }])],
      { may: true },
    ),
  ),
]);
