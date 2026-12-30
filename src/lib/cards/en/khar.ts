import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';
import { COMMANDS_KAHLESS } from './shared';

export default defineCard('Khar', [
  // "When you play this personnel, if you command {Kahless}, this personnel's cost is -1." (#1737)
  costAction(
    "When you play this personnel, if you command {Kahless}, this personnel's cost is -1.",
    withRows({ title: 'Khar', family: 'ownCost' }, ownWhen(COMMANDS_KAHLESS, 1)),
  ),
]);
