// The helpers that more than one card of SE uses. A helper of one card is in that card's file.

import { beginEngagement, removeThisFromGame, destroyThis } from '../../effectSteps';

// The engagement of Point Blank Strike and Precise Attack (#2653), "Begin an engagement involving your ship with your
// Leadership personnel aboard. That ship is Weapons +n. If you win, place this event on an opponent's ship involved.
// Otherwise, destroy this event."
export const leadershipEngagement = (weapons: number) =>
  beginEngagement('Leadership personnel', [{ types: ['personnel'], skills: ['leadership'] }], [removeThisFromGame()], {
    weapons,
    byHand: "place this event on an opponent's ship involved",
    otherwise: [destroyThis()],
  });
