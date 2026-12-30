import { ONCE_EACH_TURN } from '../../useLimit';
import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Jadzia Dax Exhilarated Explorer', [
  // (#2983, 11b-1 of #2789) A "While … facing a dilemma" action (Glossary › attempting missions, 3.h, p. 17), only at
  // a mission in the Gamma Quadrant, as Worf Honorable Explorer's. The cost discards a card of the player's pick. The
  // skill is one the faced dilemma's requirements name, and it lasts "until the end of this mission attempt".
  usedInAttempt({
    text: 'While this personnel is facing a dilemma at a [GQ] mission, you may discard a card from hand to make her gain a skill required by that dilemma until the end of this mission attempt. You may do this only once each turn.',
    label: 'Gain a skill the dilemma requires',
    window: 'facingDilemma',
    mission: { quadrant: 'g' },
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [{ kind: 'gain', target: 'self', of: { kind: 'skillRequiredByFacedDilemma' }, until: 'attempt' }],
  }),
]);
