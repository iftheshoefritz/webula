import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Infinite Combinations', [
  // An interrupt of the hand (#2399), a "While" one. The cost's personnel shares no species with the target
  // (`notSpeciesOfTarget`); the gain is one level of each skill the target has on the table, with no pick.
  usedInAttempt({
    text: 'While your personnel is facing a dilemma, discard a personnel of a different species from hand to make him or her attributes +2 and gain one level of every skill he or she already has until the end of that dilemma.',
    label: 'Attributes +2 and every skill',
    window: 'facingDilemma',
    source: 'hand',
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ types: ['personnel'] }],
          text: 'a personnel of a different species',
          notSpeciesOfTarget: true,
        },
      },
    ],
    steps: [
      { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2) },
      { kind: 'gain', target: 'chosenPersonnel', of: { kind: 'everySkillItHas' }, until: 'dilemma' },
    ],
  }),
]);
