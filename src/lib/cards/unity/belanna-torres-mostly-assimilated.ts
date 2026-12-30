import { defineCard } from '../model';
import { borgSkillLoss } from '../modifierAbilities';

export default defineCard("B'Elanna Torres Mostly Assimilated", [
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability.', true),
]);
