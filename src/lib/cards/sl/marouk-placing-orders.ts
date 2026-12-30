import { nameCard } from '../../effectSteps';
import { rowAt, when } from '../../modifiers/builders';
import type { AmountContext } from '../../modifiers/model';
import { isPersonnel } from '../../modifiers/words';
import { viewCardTitleOf } from '../../tableView';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { modifier, ALWAYS } from '../modifierAbilities';

// Whether the target is the personnel whose card title the source named (#3054).
const isNamedBy = ({ source, target }: AmountContext): boolean =>
  isPersonnel(target) && !!source.named && viewCardTitleOf(target) === source.named.toLowerCase();

export default defineCard('Marouk Placing Orders', [
  // (#3054) The pick is kept on Marouk as the card title of that personnel (`named`, while he stays in play) until the
  // order is executed again, which replaces it. A unique personnel's title names one card: "you may not have two copies
  // of the same unique card in play at the same time" (Other Important Rules › Uniqueness, p. 13). The change is a row
  // of Marouk's toward each personnel the player commands, so it follows that personnel wherever it goes, and the table
  // and the attempt read the attributes and the skills it gains. As every row's, it pauses while Marouk is stopped.
  ordered({
    text: 'One of your unique personnel present is Integrity -1, Cunning +1, and gains Chef and Waiter. This effect lasts until this order is executed again.',
    cost: [],
    steps: [
      nameCard(
        {
          kind: 'commandedPersonnel',
          test: [{ types: ['personnel'], unique: true }],
          present: true,
          text: 'one of your unique personnel present',
        },
        'inPlay',
      ),
    ],
  }),
  modifier(
    'This effect lasts until this order is executed again.',
    ALWAYS,
    rowAt('commanded', 'commanded', {
      integrity: when(isNamedBy, -1),
      cunning: when(isNamedBy, 1),
      skills: { gain: ['Chef', 'Waiter'], where: isNamedBy },
    }),
  ),
]);
