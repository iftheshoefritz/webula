import { defineCard } from '../model';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { commands } from '../../tableView';
import { costAction } from '../costAbilities';
import { withRows, ownWhen } from '../../costModels/rows';
import { scoreOnCompletion } from '../../triggers/events/missionCompleted';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('Paul Mayweather Burdened with Command', [
  costAction(
    'When you play this personnel, if you command three [SF] Dissident personnel, he is cost -3.',
    withRows(
      { title: 'Paul Mayweather Burdened with Command', label: 'Paul Mayweather', family: 'ownCost' },
      ownWhen(commands(commandedPersonnel({ affiliation: 'starfleet', keyword: 'dissident' }), '[SF] Dissident personnel', { min: 3 }), 3),
    ),
  ),
  // (#2264) A user of the completion's cover (`cover: 'user'`); the score is mandatory.
  scoreOnCompletion(
    'When this personnel uses a skill to complete a space mission, score 5 points. You may do this only once each turn.',
    'table',
    { cover: 'user', mission: { type: 's' } },
    5,
    { limit: ONCE_EACH_TURN },
  ),
]);
