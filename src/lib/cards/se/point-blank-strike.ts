import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { leadershipEngagement } from './shared';

// Point Blank Strike and Precise Attack (#2653): an engagement, as BaH!'s, of a staffed ship with an unstopped
// Leadership personnel aboard, as We Will Not Surrender's; the event stays in the core, since the order has no cost.
// "If you win, place this event on an opponent's ship involved": the opponent's ships are not on the table (#2242), so
// on a win the event leaves the game for the player, and the log and the panel tell the player to place it by hand.
// "Otherwise, destroy this event": a loss or a tie ("If the totals are tied, there is no winner.", Other Important
// Rules › Engagements, p. 14) sends it to the discard pile. Every involved ship and personnel is then stopped. The
// Damage row applies while the event is placed on a ship, as Exceed Engine Output's.
export default defineCard('Point Blank Strike', [
  // "Plays in your core."
  ordered({
    text: "Begin an engagement involving your ship with your Leadership personnel aboard. That ship is Weapons +4. If you win, place this event on an opponent's ship involved. Otherwise, destroy this event.",
    cost: [],
    steps: [leadershipEngagement(4)],
  }),
  modifier('Damage - This ship is Weapons -2.', ALWAYS, rowAt('placedOnShip', 'itsShip', { weapons: -2 })),
]);
