import { discardFromHand, draw } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';

export default defineCard("That's the Last Time", [
  // "To play this event, you must command three [SF] personnel. Discard a card from hand to draw two cards.
  // Destroy this event."
  resolvedAs('To play this event, you must command three [SF] personnel. Discard a card from hand to draw two cards. Destroy this event.', [
    discardFromHand(1),
    draw(2),
  ]),
]);
