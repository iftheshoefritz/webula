import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';

export default defineCard('Korinas Observer from the Obsidian Order', [
  // (#2826) She is a [Car] Intelligence personnel herself, so the gain reaches her as it does the others present.
  selfGain(
    'While this personnel is facing a dilemma, she and each [Car] Intelligence personnel present adds his or her Cunning to his or her Integrity.',
    {
      span: 'facingDilemma',
      adds: { from: 'cunning', to: 'integrity' },
      to: { affiliation: 'cardassian', skills: [SKILL_INDEX.intelligence] },
    },
  ),
]);
