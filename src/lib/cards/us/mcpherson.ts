import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { commandingTitled } from '../../costModels/titles/namedGroup';
import { withRows } from '../../costModels/rows';
import { KHAN } from './shared';

export default defineCard('McPherson', [
  costAction(
    'When you play this personnel, if you command {Khan Noonien Singh}, he is cost -2.',
    withRows({ title: 'McPherson', family: 'ownCost' }, commandingTitled(KHAN, 2)),
  ),
]);
