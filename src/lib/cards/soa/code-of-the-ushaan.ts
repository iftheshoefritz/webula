import { ritualDraw } from '../effectAbilities';
import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { withRows, onLimit } from '../../costModels/rows';

export default defineCard('Code of the Ushaan', [
  ritualDraw(),
  // "Plays in your core. Each player cannot spend more than seven counters during their Play and Draw Cards
  // segments." While it is in the core, the turn's limit is never above 7, whatever the grants and raises.
  {
    ...costRule(
      'Each player cannot spend more than seven counters during their Play and Draw Cards segments.',
      withRows({ title: 'Code of the Ushaan', family: 'limit' }, onLimit('core', { cap: () => ({ amount: 7, reason: 'in your core' }) })),
    ),
    rank: 10,
  },
]);
