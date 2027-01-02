import { defineCard } from '../model';
import { modifier } from '../modifierAbilities';
import { asIfInCombat } from '../../modifiers/builders';

export default defineCard('Quark Middleman', [
  // (#3272) As Pavel A. Chekov Distracting Negotiator's, for [Maq]: he and each [Maq] personnel attempting beside him
  // (Glossary › attempting missions, p. 16; Other Important Rules › Present, p. 13) count as in combat for the Hand
  // Weapons of the group only.
  modifier(
    'While this personnel is attempting a mission, he and each of your [Maq] personnel present may use Hand Weapons as if they were in combat.',
    { while: 'selfAttempting', during: 'attemptingMission' },
    asIfInCombat('Hand Weapon', '[maq]'),
  ),
]);
