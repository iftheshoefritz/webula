import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { download, shuffle } from '../../effectSteps';
import { atThatMission, coverUserPasses } from '../../triggers/events/missionCompleted';

// (#2283) A Hologram among the cover's users (`cover: 'any'`), at this mission.
export default defineCard("Nuu'Bari Space Liberate Photonic Servants", [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When your Hologram uses a skill to complete this mission, you may download a Hologram or a Holoprogram.',
      'mission',
      {
        kind: 'missionCompleted',
        cover: 'any',
        where: (event, context) => atThatMission(event, context) && coverUserPasses([{ species: ['hologram'] }])(event, context),
      },
      [download(1, 'a Hologram or a Holoprogram', [{ species: ['hologram'] }, { keywords: ['holoprogram'] }]), shuffle()],
      { may: true },
    ),
  ),
]);
