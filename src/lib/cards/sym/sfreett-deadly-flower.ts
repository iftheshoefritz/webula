import type { PartnerRequirement } from '../../dilemmaBot/gains';
import { defineCard } from '../model';
import { selfGain, immuneToDilemmas } from '../modifierAbilities';

// "A [Fed] personnel, a [Kli] personnel, and a [Rom] personnel" (Sfreett Deadly Flower, #2824).
const FED_KLI_AND_ROM: PartnerRequirement = {
  anyOf: [{ affiliation: 'federation' }],
  count: 1,
  and: [
    { anyOf: [{ affiliation: 'klingon' }], count: 1 },
    { anyOf: [{ affiliation: 'romulan' }], count: 1 },
  ],
};

export default defineCard('Sfreett Deadly Flower', [
  // (#2824) One clause with two rows: the gain and the protection hold on the same three partners.
  selfGain(
    'While this personnel is present with a [Fed] personnel, a [Kli] personnel, and a [Rom] personnel, she gains Diplomacy, Security, and Treachery and cannot be stopped by dilemmas.',
    { span: 'attemptingMission', skills: ['Diplomacy', 'Security', 'Treachery'], partner: FED_KLI_AND_ROM },
  ),
  immuneToDilemmas(
    'While this personnel is present with a [Fed] personnel, a [Kli] personnel, and a [Rom] personnel, she gains Diplomacy, Security, and Treachery and cannot be stopped by dilemmas.',
    { stop: true, when: { present: [FED_KLI_AND_ROM] } },
  ),
]);
