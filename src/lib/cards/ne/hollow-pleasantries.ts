import { defineCard } from '../model';
import { core } from '../../tableView';
import { MINUS } from '../../costModels/titles/common';
import { costRule } from '../costAbilities';
import { withRows, inCore } from '../../costModels/rows';
import { times } from '../../costModels/titles/standingRule';

export default defineCard('Hollow Pleasantries', [
  // "Plays in your core. When you play a Vorta, each opponent may draw a card. That Vorta is cost -1." (#1888) One
  // row of data: each copy makes a Vorta personnel cost −1. The opponent's draw stays by hand.
  costRule(
    'That Vorta is cost -1.',
    withRows(
      { title: 'Hollow Pleasantries', family: 'standingRule' },
      inCore(({ play, source }) => {
        const n = core(source, { title: 'Hollow Pleasantries' }).length;
        return n > 0 && play.type === 'personnel' && (play.species ?? []).includes('vorta')
          ? { cost: play.printed - n, reason: `${MINUS}${n} on a Vorta${times(n)}` }
          : null;
      }),
    ),
  ),
]);
