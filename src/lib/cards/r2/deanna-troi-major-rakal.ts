import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Deanna Troi Major Rakal', [
  selfGain(
    'While this personnel is present with a [Rom] Dissident, she is attributes +1 and gains Intelligence, Leadership and Security.',
    {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Intelligence', 'Leadership', 'Security'],
      partner: { anyOf: [{ affiliation: 'romulan', traits: ['dissident'] }], count: 1 },
    },
  ),
]);
