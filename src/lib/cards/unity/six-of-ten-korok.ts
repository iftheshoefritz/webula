import { defineCard } from '../model';
import { borgSkillLoss, immuneToDilemmas } from '../modifierAbilities';

export default defineCard('Six of Ten Korok', [
  // (#2824) His "next ability" is the protection below, which the loss takes with the skills.
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
  immuneToDilemmas('While this personnel is facing a dilemma that does not require a skill at a [DQ] mission, he cannot be killed.', {
    kill: true,
    nextAbility: true,
    when: { requiresNoSkill: true, mission: { quadrant: 'd' } },
  }),
]);
