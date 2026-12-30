import { flipThisMission } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { allConditions, thisMissionShowsFront, thisMissionShowsBack, commandsNone, commands } from '../../tableView';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

const COMMANDS_MANEUVER = commands({ of: 'events', keyword: 'maneuver' }, 'a Maneuver event');

// The back's clause (#2189), mandatory, offered while the back shows. The front's "While you command a Maneuver
// event, flip this mission." (#2856) is mandatory too, offered while the front shows, when the player's play of an
// event lands in the core while a Maneuver event is there: "You command each card you have in play" (Play and Draw
// Cards › Important Game Terms, p. 9), and an event "Plays in your core" stays there. A Maneuver event the player moves
// into the core by hand starts no trigger, and the player flips the mission by hand.
export default defineCard('Neutral Sector Support Gorkon Initiative', [
  triggered(
    { while: COMMANDS_MANEUVER },
    triggerRow(
      'While you command a Maneuver event, flip this mission.',
      'mission',
      { kind: 'played', where: (event) => event.type === 'event' && event.place === 'core' },
      [flipThisMission()],
      {
        condition: allConditions(thisMissionShowsFront(), COMMANDS_MANEUVER),
      },
    ),
  ),
  triggered(
    { turn: 'end' },
    triggerRow(
      'At the end of your turn, if you do not command a Maneuver event, flip this mission.',
      'mission',
      { kind: 'turnEnding' },
      [flipThisMission()],
      {
        condition: allConditions(
          thisMissionShowsBack(),
          commandsNone({ of: 'events', keyword: 'maneuver' }, { text: 'you do not command a Maneuver event' }),
        ),
      },
    ),
  ),
]);
