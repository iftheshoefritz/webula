import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen, onLimit } from '../../costModels/rows';

export default defineCard('Gint The First Grand Nagus', [
  // "When you play this personnel, if you command an Acquisition personnel, he is cost -3. While you command
  // four cards that have a cost of four or more, you may spend an additional counter each turn." The grant
  // (#1768) is read from the table as it stands, while Gint is unstopped and commanded, he counting himself.
  costAction(
    'When you play this personnel, if you command an Acquisition personnel, he is cost -3.',
    withRows(
      { title: 'Gint The First Grand Nagus', label: 'Gint', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ skill: 'acquisition' }), 'an Acquisition personnel'), 3),
      onLimit('unstopped', {
        grant: ({ facts }) => {
          const n = (facts.commandedCosts ?? []).filter((cost) => cost >= 4).length;
          return n >= 4 ? { amount: 1, reason: `you command ${n} cards of cost 4 or more` } : null;
        },
      }),
    ),
  ),
]);
