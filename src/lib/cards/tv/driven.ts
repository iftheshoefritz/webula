import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Driven', [
  // An interrupt of the hand (#2399). Its cost discards another [TOS] Officer from the hand; "choose one" is one pick
  // among the values of `oneOf`: attributes +5, or any skill. Both last until the end of that dilemma.
  usedInAttempt({
    text: 'When your [TOS] Officer is facing a dilemma, discard a [TOS] Officer from hand to choose one: he or she is attributes +5 until the end of that dilemma; or he or she gains a skill of your choice until the end of that dilemma.',
    label: 'Attributes +5 or a skill',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ icons: ['[tos]'], skills: ['officer'] }],
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ types: ['personnel'], icons: ['[tos]'], skills: ['officer'] }],
          text: 'a [TOS] Officer',
        },
      },
    ],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'oneOf',
          of: [
            { kind: 'attributes', changes: { integrity: 5, cunning: 5, strength: 5 } },
            { kind: 'skill', exclude: [] },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
