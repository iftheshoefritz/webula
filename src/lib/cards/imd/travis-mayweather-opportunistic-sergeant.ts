import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { noCardsInHand } from '../../tableView';

export default defineCard('Travis Mayweather Opportunistic Sergeant', [
  // (#2918) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
  // selections, p. 19): offered while this personnel faces the dilemma, so is among its eligible personnel, before the
  // dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves the chosen
  // personnel out of the random selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`),
  // one personnel for each card (`max`). Offered while the hand is empty (`noCardsInHand`). Not modelled: a selection
  // that this personnel is not eligible for, and a random selection outside a dilemma's own text.
  usedInAttempt({
    text: 'When this personnel is an eligible target for a random selection, if you have no cards in hand, you may exclude a [SF] personnel present from that selection.',
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], affiliations: ['starfleet'] }],
    condition: noCardsInHand(),
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', max: 1 }],
  }),
]);
