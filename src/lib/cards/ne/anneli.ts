import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Anneli', [
  selfGain('While you command an event in your core, this personnel is attributes +1.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    table: { count: 'coreEvents', min: 1 },
  }),
]);
