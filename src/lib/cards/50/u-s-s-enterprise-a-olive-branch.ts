import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { ownModel, perMission, hasIcon, plural } from '../../costModels/titles/missionCount';

export default defineCard('U.S.S. Enterprise-A Olive Branch', [
  costAction(
    'When you play this ship, it is cost -1 for each of your [Kli] missions.',
    ownModel(
      'U.S.S. Enterprise-A Olive Branch',
      'U.S.S. Enterprise-A',
      perMission(-1, hasIcon('[kli]'), (n) => `you command ${plural(n, '[Kli] mission', '[Kli] missions')}`),
    ),
  ),
]);
