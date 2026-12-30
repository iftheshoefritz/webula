import { type Condition, commands } from '../../tableView';
import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';

// Enduring Love's play requirement (#2623): three unstopped [TOS] personnel of printed cost 4 or more.
const ENDURING_LOVE_REQUIREMENT: Condition = commands(
  commandedPersonnel({ icon: '[tos]', where: (p) => (p.cost ?? 0) >= 4 }),
  '[TOS] personnel who each have a cost of 4 or more',
  { min: 3, text: 'you must command three [TOS] personnel who each have a cost of 4 or more' },
);

export default defineCard('Enduring Love', [
  // (#2623) The play requirement: the rule check warns on a play without it, and the order shows it as its condition.
  modifier(
    'To play this interrupt, you must command three [TOS] personnel who each have a cost of 4 or more.',
    PLAYED,
    toPlay(ENDURING_LOVE_REQUIREMENT),
  ),
  // An interrupt's order, used from the hand, which plays it (Execute Orders, p. 10). The player picks a ship of theirs
  // at a space mission that is stopped, or whose crew holds no personnel: "not staffed" reads as
  // `staffedShipAtThisMission` reads "staffed", with no check of the staffing icons. The ship, with its crew and the
  // cards on it, goes to the ship row of a headquarters mission of the player's, a place that uses no Range (Execute
  // Orders › Move a Ship, p. 10, on `ShipRowTo`).
  ordered({
    text: 'Choose one of your stopped ships (or your ship that is not staffed) at a space mission to be placed at your [HQ] mission.',
    cost: [],
    condition: { kind: 'table', ...ENDURING_LOVE_REQUIREMENT },
    steps: [
      {
        kind: 'place',
        of: {
          kind: 'yourShip',
          stoppedOrUnstaffed: true,
          atMissionType: 'space',
          text: 'one of your stopped ships (or your ship that is not staffed) at a space mission',
        },
        to: { kind: 'shipRow', atText: 'your [HQ] mission', at: { missionType: 'headquarters' } },
      },
    ],
  }),
]);
