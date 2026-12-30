import { defineCard } from '../model';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';
import { costAction } from '../costAbilities';
import { forEachHere } from '../../costModels/titles/ownCostPlace';
import { withRows, own } from '../../costModels/rows';

export default defineCard('U.S.S. Enterprise-E Flagship of the Federation', [
  costAction(
    'When you play this ship, for each [TNG] Leadership personnel at this mission, this ship is cost -1.',
    withRows(
      { title: 'U.S.S. Enterprise-E Flagship of the Federation', label: 'U.S.S. Enterprise-E', family: 'ownCost' },
      own(
        forEachHere(
          (p) => p.icons.includes('[tng]') && (p.skills[SKILL_INDEX.leadership] ?? 0) > 0,
          (n) => `${n} [TNG] Leadership personnel`,
        ),
      ),
    ),
  ),
]);
