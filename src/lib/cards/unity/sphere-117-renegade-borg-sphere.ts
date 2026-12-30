import { defineCard } from '../model';
import { keywordChange } from '../modifierAbilities';

// "Each {Drone} you own": the bot reads the personnel the player commands (#1363), and the condition holds with one
// mission at least, each a [DQ] mission, the headquarters too.
export default defineCard('Sphere 117 Renegade Borg Sphere', [
  keywordChange('While each of your missions is a [DQ] mission, each {Drone} you own gains Dissident and loses Drone.', {
    who: { keyword: 'drone' },
    gain: ['dissident'],
    lose: ['drone'],
    eachMission: { quadrant: 'd' },
  }),
]);
