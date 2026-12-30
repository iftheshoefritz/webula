import { core } from '../../tableView';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { costRule } from '../costAbilities';
import { isUniquePersonnel, firstUniquePersonnel, times } from '../../costModels/titles/standingRule';
import { withRows, inCore } from '../../costModels/rows';

export default defineCard('Disadvantage Into Advantage', [
  mustCommand('event', 3, '[TNG]'),
  // "Plays in your core. The first unique personnel played each turn costs -2."
  {
    ...costRule(
      'The first unique personnel played each turn costs -2.',
      withRows(
        { title: 'Disadvantage Into Advantage', family: 'standingRule' },
        inCore(({ play, source }) => {
          const n = core(source, { title: 'Disadvantage Into Advantage' }).length;
          return n > 0 && isUniquePersonnel(play) && firstUniquePersonnel.holds(source)
            ? { cost: play.printed - 2 * n, reason: `${firstUniquePersonnel.text(source)}${times(n)}` }
            : null;
        }),
      ),
    ),
    rank: 10,
  },
]);
