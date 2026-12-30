import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { strengthInCombat, rowAt } from '../../modifiers/builders';
import { hasWord } from '../../modifiers/words';

export default defineCard("Satan's Robot Dangerous Minion", [
  // (#3067) As the Hand Weapons' of #3066: each Hologram of its group that a combat in progress involves, itself too when
  // it is involved, for "each of your Holograms present" leaves no one out.
  modifier(
    'While in combat, each of your Holograms present is Strength +1.',
    WHILE,
    strengthInCombat((p) => hasWord(p.row?.species, 'hologram')),
  ),
  // A plain gain of its own, in or out of combat, of the keyword Hand Weapon. "If a card is on a planet, it is present
  // with any other personnel and equipment on that planet" (Other Important Rules › Present, p. 13): the three are other
  // Holograms of its away team or crew, a stopped one too, as for a partner gain the table counts (`selfGainsOn`).
  modifier(
    'If this personnel is present with three or more Holograms, it gains Hand Weapon.',
    WHILE,
    rowAt('self', 'self', {
      keywords: { who: {}, gain: ['hand weapon'], partner: { anyOf: [{ traits: ['hologram'] }], count: 3 } },
    }),
  ),
]);
