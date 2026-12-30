import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { discardEquipmentOrEventCost } from '../../costModels/titles/ownCost';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { downloadWithUsedSkill } from '../../effectSteps';

export default defineCard('Kes Experienced Ocampa', [
  // "When you play this personnel, you may discard an equipment or event card from hand to make this
  // personnel cost -2." As Goran.
  costAction('When you play this personnel, you may discard an equipment or event from hand to make this personnel cost -2.', {
    label: 'Kes',
    family: 'ownCost',
    playCost: discardEquipmentOrEventCost,
  }),
  // (#2284) A user of the completion's cover (`cover: 'user'`) at a [DQ] mission. "Each player": the player's own
  // download only. "That skill" is a skill she provided to the cover (`usedSkill`); with two, either.
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a [DQ] mission, each player may download a personnel with that skill.',
      'table',
      { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'd' } },
      [downloadWithUsedSkill('personnel with that skill', [{ types: ['personnel'] }])],
      { may: true },
    ),
  ),
]);
