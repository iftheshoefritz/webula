import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { completedMissionModel } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';

export default defineCard('William Ross "Temporary" Ally', [
  costAction(
    'When you play this personnel, if you have completed a mission requiring Diplomacy or Officer, he is cost -4.',
    completedMissionModel('William Ross "Temporary" Ally', 'William Ross', 'Diplomacy', 'Officer'),
  ),
  selfGain('While facing a dilemma, this personnel gains Intelligence and Treachery.', {
    span: 'facingDilemma',
    skills: ['Intelligence', 'Treachery'],
  }),
]);
