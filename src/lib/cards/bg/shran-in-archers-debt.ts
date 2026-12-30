import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { overcomeDilemmaToPile } from '../../effectSteps';
import { defineCard } from '../model';

export default defineCard("Shran In Archer's Debt", [
  // (#2166) A response to his stop by a dilemma, not a prevent: the stop stands. "Each dilemma beneath a mission is an
  // overcome dilemma" (Glossary › dilemma; Overcoming Dilemmas 4.a), so the row holds only while the dilemma the event
  // names is beneath a mission: most often the stop that ends a dilemma, after which the Resolve puts it there. A stop
  // while the dilemma still has actions left leaves it in the stack, not yet overcome (3.i before 4.a), and a dilemma
  // its own text placed elsewhere is not overcome: neither gives an offer. The discard is the use's cost.
  triggered(
    { when: 'stopped' },
    triggerRow(
      'When this personnel is stopped by a dilemma, you may discard a card from hand to take your overcome dilemma and place it on the bottom of your dilemma pile.',
      'self',
      {
        kind: 'stopped',
        self: true,
        byDilemma: true,
        where: (event, { view }) =>
          !!event.dilemma?.id && view.missions.some((m) => m.underMission.some((c) => c.id === event.dilemma!.id)),
      },
      [overcomeDilemmaToPile()],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
]);
