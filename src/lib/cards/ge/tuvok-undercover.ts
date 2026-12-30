import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Tuvok Undercover', [
  selfGain(
    'While this personnel is facing a dilemma and you have a [Maq] personnel present, this personnel is attributes +1 and gains Intelligence.',
    {
      span: 'facingDilemma',
      attrs: { integrity: 1, cunning: 1, strength: 1 },
      skills: ['Intelligence'],
      partner: { anyOf: [{ icons: ['[maq]'] }], count: 1 },
    },
  ),
]);
