import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { core } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, inCore } from '../../costModels/rows';
import { times } from '../../costModels/titles/standingRule';

export default defineCard('Spiteful Strategy', [
  mustCommand('event', 3, '[Dom]'),
  // "Plays in your core. When an event is played, it is cost +1." A rule of both players: on this table it
  // raises every event the player plays.
  {
    ...costAction(
      'When an event is played, it is cost +1.',
      withRows(
        { title: 'Spiteful Strategy', family: 'standingRule' },
        inCore(({ play, source }) => {
          const n = core(source, { title: 'Spiteful Strategy' }).length;
          return n > 0 && play.type === 'event' ? { cost: play.printed + n, reason: `+${n} on an event${times(n)}` } : null;
        }),
      ),
    ),
    rank: 20,
  },
]);
