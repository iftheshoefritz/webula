import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { atThatMission } from '../../triggers/events/missionCompleted';

// (#3267) A bot dilemma placed on the mission (its pile model, `titles/set60S.ts`, raises the requirements while it lies
// there): the completion half is this row, from the mission card's placed cards, at the completed mission only. It runs
// after the requirements are checked, so the completion's cover reads the raise. Mandatory, so no "may". "A dilemma being
// placed beneath a mission for any reason is being overcome" (Glossary › dilemmas, p. 17), so it goes beneath that mission.
export default defineCard('Crossroads', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When you complete this mission, this dilemma is overcome.',
      'missionCard',
      { kind: 'missionCompleted', where: atThatMission },
      [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'beneathEventMission' } }],
    ),
  ),
]);
