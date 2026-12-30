import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Hideaki Chang Conscientious Corporal', [
  selfGain('While this personnel is present with three MACOs, he and each [SF] personnel present are attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    partner: { anyOf: [{ traits: ['maco'] }], count: 3 },
  }),
]);
