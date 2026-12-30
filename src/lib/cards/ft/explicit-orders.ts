import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Explicit Orders', [
  // An interrupt of the hand (#2641), offered for the whole attempt, as Standard Punishment is. The cost's personnel
  // shares no species with the target (`notSpeciesOfTarget`, Infinite Combinations), and the copy reads the card it
  // discarded (`costCard`, Covenant) on its printed card: gained skills are not its listed skills (Play and Draw Cards
  // › Skills, p. 9).
  usedInAttempt({
    text: "When your [Dom] personnel is attempting a mission, discard a [Dom] personnel of a different species from hand to make him or her gain the discarded personnel's skills until the end of that mission attempt.",
    label: "Gain the discarded personnel's skills",
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['dominion'] }],
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ types: ['personnel'], affiliations: ['dominion'] }],
          text: 'a [Dom] personnel of a different species',
          notSpeciesOfTarget: true,
        },
      },
    ],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'copy', from: [{ of: { kind: 'costCard', text: 'the discarded personnel' }, take: { all: ['skills'] } }] },
        until: 'attempt',
      },
    ],
  }),
]);
