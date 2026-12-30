import { defineCard } from '../model';
import { crewAttemptGain } from '../modifierAbilities';

// (#2967) The ship's gain to each personnel of the Ferengi affiliation in its crew while the crew attempts a space
// mission whose requirements, as the cards in play change them, name Acquisition or Treachery.
export default defineCard('Kurdon', [
  crewAttemptGain(
    'While your personnel are attempting a space mission that requires Acquisition or Treachery, each [Fer] personnel aboard this ship is Cunning +1.',
    {
      span: 'attemptingMission',
      attrs: { cunning: 1 },
      mission: { missiontype: 's', requiresAnySkill: ['acquisition', 'treachery'] },
      who: { affiliation: 'ferengi' },
    },
  ),
]);
