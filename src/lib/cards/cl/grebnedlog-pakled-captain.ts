import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Grebnedlog Pakled Captain', [
  // (#2837) One level of Honor lost: "only one level of that skill is lost" (Glossary › skills, p. 19).
  selfGain('While present with a non-[NA] personnel, this personnel loses Honor and gains Transporters and Treachery.', {
    span: 'attemptingMission',
    skills: ['Transporters', 'Treachery'],
    loses: ['Honor'],
    partner: { anyOf: [{ notAffiliation: 'non-aligned' }], count: 1 },
  }),
]);
