import { defineCard } from '../model';
import { borgSkillLoss, selfGain } from '../modifierAbilities';

export default defineCard('Seven of Nine Annika', [
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.', true),
  selfGain('While this personnel is attempting a [DQ] mission, she and each Dissident personnel present are attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    mission: { quadrant: 'd' },
    nextAbility: true,
  }),
]);
