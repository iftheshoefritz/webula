import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard('Riley Shepard Smug Saboteur', [
  selfGain('While this personnel is present with a Treachery Admiral, he and each Cadet present gains Intelligence and Treachery.', {
    span: 'attemptingMission',
    skills: ['Intelligence', 'Treachery'],
    partner: { anyOf: [{ traits: ['admiral'], skills: [SKILL_INDEX.treachery] }], count: 1 },
  }),
]);
