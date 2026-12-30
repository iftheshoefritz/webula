import { defineCard } from '../model';
import { completedMissionModel } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';

export default defineCard('Gorkon Visionary Chancellor', [
  costAction(
    'When you play this personnel, if you have completed a mission requiring Diplomacy or Leadership, he is cost -4.',
    completedMissionModel('Gorkon Visionary Chancellor', 'Gorkon', 'Diplomacy', 'Leadership'),
  ),
]);
