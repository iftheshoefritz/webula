import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Noah Lessing Driven Officer', [
  // (#2983, 11b-1 of #2789) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
  // attempting missions, 3.h, p. 17). "Lose 5 points to …" is the cost (Glossary › actions, p. 15), so it is offered
  // only while the score is above 0 (Glossary › lose points, p. 17). The skill is one the faced dilemma's requirements
  // name, the player's pick; with none, no offer. It ends with the dilemma, the default of the window.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may lose 5 points to have him gain a skill required by that dilemma until the end of that dilemma. You may do this only once each turn.',
    label: 'Gain a skill the dilemma requires',
    window: 'facingDilemma',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'score', points: -5 }],
    steps: [{ kind: 'gain', target: 'self', of: { kind: 'skillRequiredByFacedDilemma' }, until: 'dilemma' }],
  }),
]);
