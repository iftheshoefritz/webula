import { endAttemptReturningStack } from '../../effectSteps';
import { defineCard } from '../model';
import { personnel } from '../../tableView';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Kes Getting Back', [
  // (#2982) A "While … facing a dilemma" row of her own in play, offered at the moments of the facing (7. Execute
  // Orders › Facing Dilemmas, p. 11) while she faces the dilemma unstopped. The cost is what comes before "to"
  // (Glossary › actions, p. 15): the discard, and the stop of her and each unstopped personnel present. The attempt
  // ends before the check of the mission's requirements, so it does not fail (`EndAttemptInstruction`).
  triggered(
    { while: 'personnelFacing', during: 'facingDilemma' },
    triggerRow(
      "While this personnel is facing a dilemma, you may discard a card from hand and stop her and each personnel present to end your mission attempt. That dilemma and all remaining dilemmas in the dilemma stack are returned to their owner's dilemma pile.",
      'table',
      {
        kind: 'facingDilemma',
        where: (event, { view, source }) =>
          event.personnel.some((c) => c.id === source?.id) &&
          personnel(view, { unstopped: true, where: (p) => p.id === source?.id && p.missionIndex === event.missionIndex }).length > 0,
      },
      [endAttemptReturningStack()],
      {
        may: true,
        useCost: [
          { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
          { kind: 'stop', of: { kind: 'thisAndPresent' } },
        ],
      },
    ),
  ),
]);
