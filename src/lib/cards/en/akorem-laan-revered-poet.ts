import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Akorem Laan Revered Poet', [
  selfGain('While two [Baj] personnel are in your discard pile, this personnel is attributes +2.', {
    span: 'attemptingMission',
    attrs: { integrity: 2, cunning: 2, strength: 2 },
    table: { count: 'discardPile', anyOf: [{ affiliation: 'bajoran', personnel: true }], min: 2 },
  }),
]);
