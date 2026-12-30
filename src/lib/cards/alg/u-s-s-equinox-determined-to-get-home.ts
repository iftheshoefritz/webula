import { defineCard } from '../model';
import { reportsToRule, NO_HEADQUARTERS } from '../placeAbilities';

export default defineCard('U.S.S. Equinox Determined To Get Home', [
  // The deck builder's `reportsto:` value for a deck with no headquarters (#2107), with the cards the ship takes.
  reportsToRule(
    "While you do not command a headquarters mission, you may play this ship at {Caretaker's Array}. While this ship is at a [DQ] mission, you may play [Voy] Treachery personnel, [NA] personnel, and equipment aboard this ship.",
    { name: "Caretaker's Array Equinox", label: "Caretaker's Array (Equinox)" },
    NO_HEADQUARTERS,
  ),
]);
