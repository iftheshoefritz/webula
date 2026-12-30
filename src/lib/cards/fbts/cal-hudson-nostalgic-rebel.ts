import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { ONCE_PER_DILEMMA } from '../../useLimit';

export default defineCard('Cal Hudson Nostalgic Rebel', [
  // (#2977, 12a-2 of #2816) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
  // attempting missions, 3.h, p. 17). The cost is what comes before "to" (Glossary › actions, p. 15): a discard of a
  // card from hand. "A skill" is one he has, the player's pick, and he loses one level of it until the end of that
  // dilemma: "When a skill is lost (subtracted), only one level of that skill is lost." (Glossary › skills, p. 19)
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard a card from hand to make him lose a skill until the end of that dilemma. You may do this only once each dilemma.',
    label: 'Lose a skill',
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    limit: ONCE_PER_DILEMMA,
    steps: [{ kind: 'lose', target: 'self', of: { kind: 'skillItHas' }, until: 'dilemma', oneLevel: true }],
  }),
]);
