import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';
import { rowAt } from '../../modifiers/builders';

export default defineCard('Orum Awoken From the Nightmare', [
  // (#2838) "Interlink: <skill>" is a keyword of the card data ("Drone. Interlink: Geology."), so this is a keyword he
  // gains, which a count of Interlink personnel reads. The table does not model the use of an Interlink skill.
  modifier(
    'While you do not command a [Bor] non-Dissident personnel, this personnel gains Interlink: Telepathy.',
    WHILE,
    rowAt('self', 'self', {
      keywords: {
        who: {},
        gain: ['interlink: telepathy'],
        table: { count: 'commanded', anyOf: [{ affiliation: 'borg', notTraits: ['dissident'] }], max: 0 },
      },
    }),
  ),
]);
