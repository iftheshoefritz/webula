import { discardFromHand, draw } from '../../effectSteps';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Downfallen Civilization', [
  // "To play this event, you must command a Medical Vidiian. Discard a card from hand to draw two cards (or
  // draw three cards if you do not command a completed mission). Destroy this event."
  resolvedAs(
    'To play this event, you must command a Medical Vidiian. Discard a card from hand to draw two cards (or draw three cards if you do not command a completed mission). Destroy this event.',
    [discardFromHand(1), draw(2, { withoutCompleted: 3 })],
  ),
]);
