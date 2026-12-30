import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { leadershipEngagement } from './shared';

export default defineCard('Precise Attack', [
  // "Plays in your core."
  ordered({
    text: "Begin an engagement involving your ship with your Leadership personnel aboard. That ship is Weapons +2. If you win, place this event on an opponent's ship involved. Otherwise, destroy this event.",
    cost: [],
    steps: [leadershipEngagement(2)],
  }),
  modifier('Damage - This ship is Range -2.', ALWAYS, rowAt('placedOnShip', 'itsShip', { range: -2 })),
]);
