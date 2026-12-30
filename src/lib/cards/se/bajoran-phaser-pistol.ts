import { strengthInCombat } from '../../modifiers/builders';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('Bajoran Phaser Pistol', [
  // (#3066) As Vidiian Harvester's: the [Baj] personnel of its group that a combat in progress involves.
  modifier(
    'While in combat, each of your [Baj] personnel present is Strength +1.',
    WHILE,
    strengthInCombat((p) => hasAffiliation(p, 'bajoran')),
  ),
]);
