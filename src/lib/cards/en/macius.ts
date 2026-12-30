import { defineCard } from '../model';
import { fromDiscardToHand } from '../../effectSteps';
import { ordered } from '../effectAbilities';

export default defineCard('Macius', [
  // (#3043) The cost is his own card to the discard pile ("Place this personnel in your discard pile"), so the take
  // runs with him there: he is a [Maq] personnel, and the text does not forbid taking him back. "Whenever you take a
  // card from your discard pile, you must reveal that card to all players" (Glossary › discarding, p. 17): the take's
  // record names it.
  ordered({
    text: 'Place this personnel in your discard pile to take a [Maq] personnel or {For the Cause} from your discard pile into hand.',
    cost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
    steps: [
      fromDiscardToHand(1, '[Maq] personnel or {For the Cause}', [
        { types: ['personnel'], icons: ['[maq]'] },
        { titles: ['for the cause'] },
      ]),
    ],
  }),
]);
