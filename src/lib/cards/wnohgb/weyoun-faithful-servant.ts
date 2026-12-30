import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Weyoun Faithful Servant', [
  selfGain('While this personnel is present with {Odo}, he is attributes +2 and gains Honor.', {
    span: 'attemptingMission',
    attrs: { integrity: 2, cunning: 2, strength: 2 },
    skills: ['Honor'],
    partner: { anyOf: [{ title: 'odo' }], count: 1 },
  }),
]);
