import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Weyoun Instrument of the Founders', [
  selfGain('While this personnel is present with a Founder, he is attributes +2 and gains Security.', {
    span: 'attemptingMission',
    attrs: { integrity: 2, cunning: 2, strength: 2 },
    skills: ['Security'],
    partner: { anyOf: [{ traits: ['founder'] }], count: 1 },
  }),
]);
