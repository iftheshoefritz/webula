import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Common Enemy', [
  // An interrupt of the hand (#2399), a "While" one. The count is read at the use, over the attempting group, the
  // target's personnel present, and the change keeps it until the end of the attempt, not of the dilemma.
  usedInAttempt({
    text: 'While your personnel is facing a dilemma, count the number of different affiliations among your personnel present. He or she is attributes +1 for each affiliation counted until the end of this mission attempt (limit +8).',
    label: 'Attributes +1 per affiliation',
    window: 'facingDilemma',
    source: 'hand',
    steps: [
      {
        kind: 'modify',
        target: 'chosenPersonnel',
        changes: PERSONNEL_PLUS(1),
        by: { differentAffiliations: 'present', max: 8 },
        until: 'attempt',
      },
    ],
  }),
]);
