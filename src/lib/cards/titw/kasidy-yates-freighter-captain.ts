import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Kasidy Yates Freighter Captain', [
  // "Your staffed ship" (#2964): a ship of the player's at the attempted mission with a personnel aboard, as the bot reads
  // "staffed" (`shipsAtMission`). At a space mission the attempting ship is one.
  selfGain(
    'While this personnel is attempting a mission, if your staffed ship is at this mission, she is attributes +2 and gains Honor and Navigation.',
    {
      span: 'attemptingMission',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      skills: ['Honor', 'Navigation'],
      mission: { staffedShip: true },
    },
  ),
]);
