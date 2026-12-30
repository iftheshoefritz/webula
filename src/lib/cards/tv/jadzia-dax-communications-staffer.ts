import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Jadzia Dax Communications Staffer', [
  // A stopped [Pa] personnel counts, as a partner of every gain the table counts (`selfGainsOn`).
  selfGain('While this personnel is present with three [Pa] personnel, she is attributes +1 and gains Anthropology.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Anthropology'],
    partner: { anyOf: [{ icons: ['[pa]'] }], count: 3 },
  }),
]);
