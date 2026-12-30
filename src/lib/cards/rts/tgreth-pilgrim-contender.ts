import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard("T'Greth Pilgrim Contender", [
  // (#3019, 13b-2 of #2758) "When a card is to be chosen by random selection, shuffle together all eligible cards …"
  // (Glossary › selections, p. 19): offered while he faces the dilemma at a [DQ] mission, so is among its eligible
  // personnel, before the dilemma's first action, as Remata'Klan's. Each use destroys an Assault event, the cost, and
  // leaves one Klingon personnel present, himself too, out of the random selections of the faced dilemma's own text until
  // that dilemma ends (`excludeChosen`). Not modelled: a selection that he is not eligible for.
  usedInAttempt({
    text: 'While this personnel is eligible for a random selection at a [DQ] mission, you may destroy your Assault event to exclude one of your Klingon personnel present from that selection.',
    label: 'Exclude from random selections',
    window: 'facingDilemma',
    mission: { quadrant: 'd' },
    who: [{ types: ['personnel'], species: ['klingon'] }],
    cost: [{ kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['assault'] }], text: 'your Assault event' } }],
    steps: [{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma' }],
  }),
]);
