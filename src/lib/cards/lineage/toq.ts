import { commands } from '../../tableView';
import { defineCard } from '../model';
import { discardFromHand, draw } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';
import { tableCondition } from '../../playModels/rows';

export default defineCard('Toq', [
  // (#2872) The discard is a "may" cost with the draw after it, as Logan Black's: Skip draws nothing, and an empty hand
  // refuses the discard. Toq is no unique personnel, so he is never the [Rom] Klingon of his own condition.
  whenPlayed('When you play this personnel, if you command a unique [Rom] Klingon, you may discard a card from hand to draw two cards.', {
    steps: [discardFromHand(1, true), draw(2)],
    condition: tableCondition(
      commands(
        { of: 'personnel', unstopped: true, affiliation: 'romulan', species: 'klingon', where: (p) => p.unique === true },
        'a unique [Rom] Klingon',
      ),
    ),
    text: 'You may discard a card from hand to draw two cards.',
  }),
]);
