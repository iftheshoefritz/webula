import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { commandingTitled } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';
import { KHAN } from './shared';

export default defineCard('Kati', [
  costAction(
    'When you play this personnel, if you command {Khan Noonien Singh}, she is cost -2.',
    withRows({ title: 'Kati', family: 'ownCost' }, commandingTitled(KHAN, 2)),
  ),
]);
