import { defineCard } from '../model';
import { borgSkillLoss } from '../modifierAbilities';

export default defineCard('Third of Five Altruistic Individual', [
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
]);
