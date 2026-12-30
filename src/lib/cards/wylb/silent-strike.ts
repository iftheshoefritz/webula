import { toPlay } from '../../modifiers/builders';
import { type Condition, staffedShipOnCoreCard } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { beginEngagement } from '../../effectSteps';

// Silent Strike's play requirement (#2738): a staffed ship on {Engage Cloak} since an earlier turn.
const SILENT_STRIKE_REQUIREMENT: Condition = staffedShipOnCoreCard('Engage Cloak', {
  text: 'you must command a staffed ship that has been on Engage Cloak since the start of your turn',
});

// Silent Strike (#2738): Engage Cloak has no model, so the player puts a ship on it by hand, a drop on the core event,
// and it keeps its crew there (Glossary › play and place, p. 18). An interrupt's order, used from the hand: its use
// plays it (Execute Orders, p. 10). "Take your staffed ship off Engage Cloak" and "place it" are one move on the table,
// the verb place of that ship to the ship row of a mission the player picks, never a headquarters mission: a place
// uses no Range (Execute Orders › Move a Ship, p. 10). "where an opponent's ship is at": the opponent's ships are not on
// the table (#2242), so the player's pick says so, as the begin of every engagement does. The engagement involves that
// ship alone (`placedShip`) and "your personnel aboard" it (Other Important Rules › Engagements, p. 14). "randomly kill
// two opponent's personnel involved": the log and the panel tell the player to do it by hand. The ship and its crew
// are then stopped.
export default defineCard('Silent Strike', [
  modifier(
    'To play this interrupt, you must command a staffed ship that has been on {Engage Cloak} since the start of your turn.',
    PLAYED,
    toPlay(SILENT_STRIKE_REQUIREMENT),
  ),
  ordered({
    text: "Take your staffed ship off Engage Cloak to place it at a non-headquarters mission where an opponent's ship is at and begin an engagement involving your personnel aboard that ship. If you win, randomly kill two opponent's personnel involved.",
    cost: [],
    condition: { kind: 'table', ...SILENT_STRIKE_REQUIREMENT },
    steps: [
      {
        kind: 'place',
        of: { kind: 'yourShip', onCoreCardTitled: 'engage cloak', text: 'your staffed ship on Engage Cloak' },
        to: { kind: 'shipRow', atText: 'a non-headquarters mission', notHeadquarters: true },
      },
      beginEngagement('personnel aboard that ship', [{ types: ['personnel'] }], [], {
        placedShip: true,
        byHand: "randomly kill two opponent's personnel involved",
      }),
    ],
  }),
]);
