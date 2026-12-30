import { defineCard } from '../model';
import { printedHeadquartersRule, noOtherHeadquartersRule } from '../placeAbilities';
import { isPersonnel, str, hasIcon } from '../../playPlaces/words';

export default defineCard('Bajor Terok Nor', [
  printedHeadquartersRule(
    'You may play [AU][Baj] cards, [AU][Car] cards, [AU][Fer] cards, [AU][Kli] cards, [AU][Non] cards, and equipment at this mission.',
  ),
  noOtherHeadquartersRule('You cannot command another headquarters mission.'),
  // The [AU] it grants is read by its own rule only: a non-unique [Car] or [Kli] personnel is an [AU][Car] or [AU][Kli]
  // card there.
  {
    clause: 'Each non-unique [Car] personnel and non-unique [Kli] personnel you own gains [AU].',
    is: 'continuous',
    opens: { always: true },
    model: {
      concern: 'place',
      row: {
        gains: (card) =>
          isPersonnel(card) && str(card.unique) === 'n' && (hasIcon(card, '[car]') || hasIcon(card, '[kli]')) ? ['[au]'] : [],
      },
    },
  },
]);
