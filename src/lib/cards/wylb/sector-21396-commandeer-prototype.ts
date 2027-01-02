import { defineCard } from '../model';
import { shuffle } from '../../effectSteps';
import { onThisCompleted } from '../../triggers/events/missionCompleted';

export default defineCard('Sector 21396 Commandeer Prototype', [
  // (#2823) A download into play, not into the hand: the ship goes to this mission's ship row (`here`), stopped, and the
  // deck is shuffled ("Then shuffle your deck", Play and Draw Cards › Important Game Terms, p. 9). The affiliation named
  // is any affiliation, kept on that ship (`keptAffiliation`), which replaces its own: "When a card becomes a different
  // affiliation, it loses its previous affiliation." (How the Card Types Fit Together › Affiliations, p. 6).
  onThisCompleted(
    'When you complete this mission, you may download a ship, place it here, and name an affiliation. That ship becomes that affiliation. (It is stopped.)',
    [
      {
        kind: 'download',
        of: { kind: 'test', test: [{ types: ['ship'] }], testText: 'a ship' },
        upTo: 1,
        to: { kind: 'shipRow', atText: 'this mission', here: true },
        stopped: true,
        // With no ship in the deck the panel offers Skip, as after any other download that finds nothing.
        may: true,
      },
      shuffle(),
      { kind: 'chooseValue', of: { kind: 'affiliation', anyOn: 'downloadedShip' } },
    ],
    { may: true },
  ),
]);
