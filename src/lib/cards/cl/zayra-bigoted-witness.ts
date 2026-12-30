import { defineCard } from '../model';
import { skillLoss } from '../modifierAbilities';

export default defineCard('Zayra Bigoted Witness', [
  // (#2838) "Cannot use his skills" is read as the loss of all of them, for every check of a skill.
  skillLoss('While this personnel is present with your non-[Baj] personnel, he cannot use his skills.', {
    partner: { anyOf: [{ notAffiliation: 'bajoran' }], count: 1 },
    nextAbility: false,
  }),
]);
