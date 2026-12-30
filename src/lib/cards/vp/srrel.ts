import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard("S'rrel", [
  selfGain('While this personnel is present with your Honor personnel, he is Integrity +2.', {
    span: 'attemptingMission',
    attrs: { integrity: 2 },
    partner: { anyOf: [{ skills: [SKILL_INDEX.honor] }], count: 1 },
  }),
  selfGain('While this personnel is present with your Treachery personnel, he is Strength +2.', {
    span: 'attemptingMission',
    attrs: { strength: 2 },
    partner: { anyOf: [{ skills: [SKILL_INDEX.treachery] }], count: 1 },
  }),
]);
