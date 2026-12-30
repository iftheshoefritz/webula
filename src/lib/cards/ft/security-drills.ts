import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Security Drills', [
  // An event of the core (#1959). The page offers it on the revealed dilemma, at the start of the dilemma and at
  // each moment between its actions ("2. Execute Orders" › "Facing Dilemmas", p. 11): the bot's Resolve stops at a
  // moment where it is offered (#2070), and the skill counts for the actions after it.
  usedInAttempt({
    text: 'While your personnel is facing a dilemma, you may place a [Fed] card from hand on this event to make that personnel gain a skill he or she already has until the end of that dilemma.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    source: 'core',
    cost: [
      {
        kind: 'place',
        of: { kind: 'fromHand', count: 1, test: [{ affiliations: ['federation'] }], text: 'a [Fed] card from hand' },
        to: { kind: 'onThis' },
      },
    ],
    steps: [{ kind: 'gain', target: 'chosenPersonnel', of: { kind: 'skillItHas' } }],
  }),
]);
