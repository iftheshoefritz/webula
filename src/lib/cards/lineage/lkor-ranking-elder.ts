import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

// L'Kor Ranking Elder's clause (#2918), the text of his two rows.
const LKOR_EXCLUDES =
  'When this personnel is an eligible target for a random selection, you may discard a Klingon from hand to exclude a [Rom] personnel (or two Klingons) present from that selection.';

export default defineCard("L'Kor Ranking Elder", [
  // (#2918) "When a card is to be chosen by random selection, shuffle together all eligible cards …" (Glossary ›
  // selections, p. 19): offered while this personnel faces the dilemma, so is among its eligible personnel, before the
  // dilemma's first action as Shrouded in Light's (7. Execute Orders › Facing Dilemmas, p. 11). The use leaves the chosen
  // personnel out of the random selections of the faced dilemma's own text until that dilemma ends (`excludeChosen`),
  // one use for each card (`max`). The cost discards a Klingon personnel from hand; the chosen personnel is a [Rom] one
  // or a Klingon, and a second row, free, goes on with the second of "two Klingons" (`after`). Not modelled: a
  // selection that this personnel is not eligible for, and a random selection outside a dilemma's own text.
  usedInAttempt({
    text: LKOR_EXCLUDES,
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    who: [
      { types: ['personnel'], affiliations: ['romulan'] },
      { types: ['personnel'], species: ['klingon'] },
    ],
    cost: [
      { kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], species: ['klingon'] }], text: 'a Klingon' } },
    ],
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', max: 1 }],
  }),
  usedInAttempt({
    text: LKOR_EXCLUDES,
    label: 'Exclude a second Klingon from random selections',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], species: ['klingon'] }],
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', max: 2, after: 1 }],
  }),
]);
