import { unstop } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { completedMissionModel } from '../../costModels/titles/completedMission';
import { costAction } from '../costAbilities';

export default defineCard('Shakaar Edon First Minister of Bajor', [
  costAction(
    'When you play this personnel, if you have completed a mission requiring Anthropology or Leadership, he is cost -4.',
    completedMissionModel('Shakaar Edon First Minister of Bajor', 'Shakaar Edon', 'Anthropology', 'Leadership'),
  ),
  // (#2943) A completion of a mission of 40 points or more, read from the slot's printed points. "Each of your stopped
  // [Baj] personnel": every one the player commands, anywhere, with no pick, as Savar Alien Pawn's `each`.
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When your personnel complete a mission worth 40 or more points, you may unstop each of your stopped [Baj] personnel.',
      'table',
      { kind: 'missionCompleted', mission: { where: (m) => m.points >= 40 } },
      [unstop(0, 'stopped [Baj] personnel', [{ types: ['personnel'], affiliations: ['bajoran'] }], { each: true })],
      { may: true },
    ),
  ),
]);
