import { defineCard } from '../model';
import { groupFacingGain } from '../modifierAbilities';

export default defineCard('Chakotay Freedom Fighter', [
  // (#2971) [Maq] is an icon. "Other": never himself, though he has it.
  groupFacingGain('While this personnel is facing a dilemma, each of your other [Maq] personnel present is attributes +1.', {
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    to: { icons: ['[maq]'] },
    others: true,
  }),
]);
