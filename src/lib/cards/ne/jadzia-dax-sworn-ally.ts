import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard('Jadzia Dax Sworn Ally', [
  selfGain('While this personnel is present with an Honor Klingon, she is attributes +1 and gains Honor.', {
    span: 'attemptingMission',
    attrs: { integrity: 1, cunning: 1, strength: 1 },
    skills: ['Honor'],
    partner: { anyOf: [{ traits: ['klingon'], skills: [SKILL_INDEX.honor] }], count: 1 },
  }),
]);
