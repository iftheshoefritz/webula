import { defineCard } from '../model';
import { completedMissionModel } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';

export default defineCard('Data Lucasian Chair', [
  costAction(
    'When you play this personnel, if you have completed a mission requiring Diplomacy or Leadership, he is cost -4.',
    completedMissionModel('Data Lucasian Chair', 'Data', 'Diplomacy', 'Leadership'),
  ),
]);
