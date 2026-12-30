import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Quark Little Green Man', [
  selfGain('While this personnel is present with a [Pa] personnel, he is attributes +1 and gains Acquisition, Diplomacy, and Treachery.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Acquisition', 'Diplomacy', 'Treachery'],
    partner: { anyOf: [{ icons: ['[pa]'] }], count: 1 },
  }),
]);
