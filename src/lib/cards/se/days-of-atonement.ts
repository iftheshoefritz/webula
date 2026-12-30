import { discardFromHand, draw } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Days of Atonement', [
  // The four events below each have a condition of play, which the table does not check (#1745).
  // "To play this event, you must command a [Baj] Anthropology personnel. Discard a card from hand to draw
  // two cards. Destroy this event."
  resolvedAs(
    'To play this event, you must command a [Baj] Anthropology personnel. Discard a card from hand to draw two cards. Destroy this event.',
    [discardFromHand(1), draw(2)],
  ),
]);
