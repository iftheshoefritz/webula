import { defineCard } from '../model';
import { borgSkillLoss } from '../modifierAbilities';

export default defineCard('Locutus Almost Human', [
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
]);
