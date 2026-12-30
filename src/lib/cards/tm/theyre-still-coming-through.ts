import { unstop } from '../../effectSteps';
import { toPlay, rowAt } from '../../modifiers/builders';
import { commandsCardTitled } from '../../tableView';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { modifier, PLAYED, ALWAYS } from '../modifierAbilities';

const ORDER = 'Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may do this only once each turn.';

export default defineCard("They're Still Coming Through!", [
  modifier(
    'To play this event, you must command {To Rule in Hell}.',
    PLAYED,
    toPlay(commandsCardTitled('To Rule in Hell', { text: 'you must command {To Rule in Hell}' })),
  ),
  // A core event sets the fewest personnel an attempt may begin with (#1917).
  modifier(
    'You cannot begin a mission attempt with fewer than six personnel.',
    ALWAYS,
    rowAt(
      'core',
      'attempting',
      { attempt: 'forbid' },
      { minAttempting: 6, words: 'you cannot begin a mission attempt with fewer than six personnel' },
    ),
  ),
  // Its order (#2020): "Order - Lose 5 points to unstop up to four of your Genetically Enhanced personnel. You may
  // do this only once each turn." Any away team or crew of the player.
  {
    clause: `Order - ${ORDER}`,
    is: 'action',
    opens: { order: true },
    limit: ONCE_EACH_TURN,
    model: {
      concern: 'order',
      row: {
        text: ORDER,
        cost: [{ kind: 'score', points: -5 }],
        limit: ONCE_EACH_TURN,
        steps: [unstop(4, 'of your Genetically Enhanced personnel', [{ types: ['personnel'], keywords: ['genetically enhanced'] }])],
      },
    },
  },
  // Its guard of its own command (#2448), read by every take of command (`mayLoseCommandTo`): a cause owned by the
  // event's commander is refused. Only a bot dilemma takes command today, and it takes personnel, so the guard has
  // no source in a real game yet.
  modifier(
    'Cards you own cannot make you lose command of this event.',
    ALWAYS,
    rowAt(
      'core',
      'self',
      { loseCommand: 'forbid' },
      { refuses: 'owned', words: 'cards you own cannot make you lose command of this event' },
    ),
  ),
]);
