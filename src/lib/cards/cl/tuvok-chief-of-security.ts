import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard('Tuvok Chief of Security', [
  // (#2973) "A dilemma's requirements are any skills, attributes, or characteristics that appear in **boldface** in its
  // game text" (Glossary › dilemmas, p. 17): the gain holds only against a dilemma whose own checks read Officer or
  // Security, and adds to that dilemma's checks, not to the mission's requirements after the last one.
  selfGain(
    'While this personnel is facing a dilemma that requires Officer or Security at a [DQ] mission, he is attributes +2 and gains Security.',
    {
      span: 'facingDilemma',
      attrs: { integrity: 2, cunning: 2, strength: 2 },
      skills: ['Security'],
      mission: { quadrant: 'd' },
      dilemmaRequires: ['Officer', 'Security'],
    },
  ),
]);
