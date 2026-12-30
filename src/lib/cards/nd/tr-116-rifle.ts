import { strengthInCombat } from '../../modifiers/builders';
import { hasAffiliation, hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard('TR-116 Rifle', [
  // (#3066) As Vidiian Harvester's: the [Fed] Treachery personnel of its group that a combat in progress involves. Not
  // modelled: the order, which kills an opponent's personnel present; the opponent's personnel are not on the solo
  // table (#2242, #1758), left to #2759.
  modifier(
    'While in combat, each of your [Fed] Treachery personnel present is Strength +1.',
    WHILE,
    strengthInCombat((p) => hasAffiliation(p, 'federation') && hasSkill(p, 'treachery')),
  ),
]);
