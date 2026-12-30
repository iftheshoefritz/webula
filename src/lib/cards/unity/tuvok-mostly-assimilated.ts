import { defineCard } from '../model';
import { borgSkillLoss, selfGain } from '../modifierAbilities';

export default defineCard('Tuvok Mostly Assimilated', [
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
  selfGain('While this personnel is facing a dilemma at a [DQ] mission, he gains Law, Leadership, Officer and Security.', {
    span: 'facingDilemma',
    skills: ['Law', 'Leadership', 'Officer', 'Security'],
    mission: { quadrant: 'd' },
    nextAbility: true,
  }),
]);
