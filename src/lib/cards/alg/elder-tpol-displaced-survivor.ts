import { defineCard } from '../model';
import { removedToDeck, shuffle } from '../../effectSteps';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

// (#2282) A user of the cover. The cards removed from the game lie set apart in the discard pile (`removedFromGame`);
// each one of the test goes back into the draw deck, which the step after shuffles. A game by hand holds only the
// player's own cards, so "that you own" and "his or her owner's deck" are the player's.
export default defineCard("Elder T'Pol Displaced Survivor", [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      "When this personnel uses a skill to complete a mission, you may shuffle each non-Human [SF] personnel that you own that has been removed from the game into his or her owner's deck.",
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [
        removedToDeck('non-Human [SF] personnel', [{ types: ['personnel'], affiliations: ['starfleet'], notSpecies: ['human'] }]),
        shuffle(),
      ],
      { may: true },
    ),
  ),
]);
