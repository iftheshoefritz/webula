import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('He Speaks in Shale', [
  // An interrupt of the hand (#2599), with no cost. The change counts the printed cost of the faced dilemma, read at the
  // use (`facedDilemma`), and ends with that dilemma, the default of a `facingDilemma` row.
  usedInAttempt({
    text: "When your [SF] personnel is facing a dilemma, add that dilemma's cost to each of that personnel's attributes. This effect lasts until the end of that dilemma.",
    label: "Attributes + the dilemma's cost",
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['starfleet'] }],
    steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(1), by: { facedDilemma: 'cost' } }],
  }),
]);
