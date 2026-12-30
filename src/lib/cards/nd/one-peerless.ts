import { defineCard } from '../model';
import { borgSkillLoss } from '../modifierAbilities';

export default defineCard('One Peerless', [
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills.', false),
]);
