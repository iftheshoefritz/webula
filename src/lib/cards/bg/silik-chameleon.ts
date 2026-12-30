import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Silik Chameleon', [
  // (#2983, 11b-1 of #2789) A "While … facing a dilemma" action (Glossary › attempting missions, 3.h, p. 17) whose
  // cost, before "to" (Glossary › actions, p. 15), discards a card of the hand the page picks at random. The skill is
  // one the faced dilemma's requirements name, and it outlasts the dilemma: "until the end of this turn".
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard a random card from hand to make him gain a skill that is required by that dilemma until the end of this turn. You may do this only once each turn.',
    label: 'Gain a skill the dilemma requires',
    window: 'facingDilemma',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
    steps: [{ kind: 'gain', target: 'self', of: { kind: 'skillRequiredByFacedDilemma' }, until: 'turn' }],
  }),
]);
