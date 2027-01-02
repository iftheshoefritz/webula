import { defineCard } from '../model';
import { modifier } from '../modifierAbilities';
import { asIfInCombat } from '../../modifiers/builders';

export default defineCard('Pavel A. Chekov Distracting Negotiator', [
  // (#3272) "While this personnel is attempting a mission" is the whole attempt (Glossary › attempting missions, p. 16),
  // and "present" his away team or the crew he attempts with: "If a card is on a planet, it is present with any other
  // personnel and equipment on that planet" (Other Important Rules › Present, p. 13). He and each [TOS] personnel
  // attempting beside him count as in combat for the Hand Weapons of the group only, each still by the weapon's own
  // text; no combat begins. "May use" applies on its own, as every modelled "While in combat" bonus does.
  modifier(
    'While this personnel is attempting a mission, he and each of your [TOS] personnel present may use Hand Weapons as if they were in combat.',
    { while: 'selfAttempting', during: 'attemptingMission' },
    asIfInCombat('Hand Weapon', '[tos]'),
  ),
]);
