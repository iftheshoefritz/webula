import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Naomi Wildman Astrometrics Officer', [
  // (#3023, 12b-1-1 of #2979) A "While … facing a dilemma" action of her own, Overrun's change of the faced dilemma's
  // random selections (Glossary › selections, p. 19), keyed to that dilemma to the end of the attempt. The cost, what
  // comes before "to" (Glossary › actions, p. 15), destroys an event of hers with the keyword Temporal whose printed
  // cost is at least the faced dilemma's (`costAtLeastFacedDilemma`): the offer, the pick and the payment all leave a
  // cheaper one out.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may destroy your Temporal event that has a cost greater than or equal to the cost of that dilemma to make each random selection made by that dilemma your choice instead. This effect lasts until the end of the mission attempt.',
    label: 'Random selections are your choice',
    window: 'facingDilemma',
    cost: [
      {
        kind: 'destroy',
        of: {
          kind: 'commanded',
          test: [{ types: ['event'], keywords: ['temporal'] }],
          costAtLeastFacedDilemma: true,
          text: 'your Temporal event that has a cost greater than or equal to the cost of that dilemma',
        },
      },
    ],
    steps: [{ kind: 'changeSelection', to: 'randomIsPlayerChoice' }],
  }),
]);
