import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Larg Piece of Baktag', [
  // A counted gain (#2965): the events of the core with the keyword Assault or Maneuver, the events the player commands.
  selfGain(
    'While this personnel is attempting a mission, he is attributes +1 for each Assault and Maneuver event you command (limit +3).',
    {
      span: 'attemptingMission',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      per: { count: 'coreEvents', anyOf: [{ traits: ['assault'] }, { traits: ['maneuver'] }] },
      limit: 3,
    },
  ),
]);
