import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Soto (Klingon)', [
  selfGain('While you command an Assault or Maneuver event, this personnel gains Geology and Treachery.', {
    span: 'attemptingMission',
    skills: ['Geology', 'Treachery'],
    table: { count: 'coreEvents', anyOf: [{ traits: ['assault'] }, { traits: ['maneuver'] }], min: 1 },
  }),
]);
