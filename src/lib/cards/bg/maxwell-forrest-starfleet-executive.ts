import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Maxwell Forrest Starfleet Executive', [
  // A continuous gain for the attempt despite "When" (#2964): "(When/While) . . . is attempting a mission" triggers
  // "may be used until the end of the mission attempt" (Glossary › attempting missions, 5.a, p. 16). The first
  // completion is read from the log (`completions`) as the attempt begins.
  selfGain(
    'When this personnel is attempting a mission, if the first mission you completed this game was a space mission, this personnel is attributes +1.',
    {
      span: 'attemptingMission',
      attempting: true,
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      table: { count: 'firstCompleted', missiontype: 's', min: 1 },
    },
  ),
]);
