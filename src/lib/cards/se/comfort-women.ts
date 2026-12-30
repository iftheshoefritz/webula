import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Comfort Women', [
  // An interrupt of the hand (#2401), offered for the whole attempt, one offer per Gul or Legate of the attempting
  // group with a skill to gain. "At that mission" is every away team and crew there; the gained skill and the +1 of
  // each Gul and Legate involved last until the end of the attempt.
  usedInAttempt({
    text: 'When your Gul or Legate is attempting a mission, he or she gains one skill from your non-[Car] personnel at that mission. Also, each of your Guls and Legates involved is attributes +1. These effects last until the end of that mission attempt.',
    label: 'Gain a skill, attributes +1',
    source: 'hand',
    who: [{ types: ['personnel'], keywords: ['gul', 'legate'] }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'skillOfPersonnel', test: [{ types: ['personnel'], notAffiliations: ['cardassian'] }], where: 'atMission' },
      },
      { kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) },
    ],
  }),
]);
