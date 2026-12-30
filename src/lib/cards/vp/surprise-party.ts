import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { withRows, onLimit } from '../../costModels/rows';

export default defineCard('Surprise Party', [
  // "Plays in your core. You may spend an additional counter each turn." The table checks it: +1 to the
  // limit of the turn while a copy is in the core, one grant however many copies.
  {
    ...costRule(
      'You may spend an additional counter each turn.',
      withRows({ title: 'Surprise Party', family: 'limit' }, onLimit('core', { grant: () => ({ amount: 1, reason: 'in your core' }) })),
    ),
    rank: 10,
  },
]);
