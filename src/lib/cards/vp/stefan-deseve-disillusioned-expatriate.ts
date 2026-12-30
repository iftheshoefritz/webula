import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Stefan DeSeve Disillusioned Expatriate', [
  // He is a Dissident himself, and is not present with himself.
  selfGain('While this personnel is present with a {Dissident} or a [Fed][Cmd] personnel, he is attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    partner: { anyOf: [{ traits: ['dissident'] }, { affiliation: 'federation', icons: ['[cmd]'] }], count: 1 },
  }),
]);
