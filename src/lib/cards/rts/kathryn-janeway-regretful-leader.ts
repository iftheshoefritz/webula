import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { completedMissionModel } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';

export default defineCard('Kathryn Janeway Regretful Leader', [
  costAction(
    'When you play this personnel, if you have completed a mission requiring Engineer or Science, she is cost -4.',
    completedMissionModel('Kathryn Janeway Regretful Leader', 'Kathryn Janeway', 'Engineer', 'Science'),
  ),
  // (#2848) "Each player may": the player's half only. The opponent's is not reachable on the solo table (#2242).
  whenPlayed(
    'When you play this personnel, each player may download an equipment card or a Temporal card.',
    playDownload('an equipment card or a Temporal card', { types: ['equipment'] }, { keywords: ['temporal'] }),
  ),
]);
