import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Protection of the Tal Shiar', [
  // An interrupt of the hand (#2598), with no cost. Attributes +1 and the copy go to the same personnel, until the end
  // of that dilemma; offered only while a [Rom] Intelligence personnel at the mission gives a value (`gainPickable`).
  usedInAttempt({
    text: 'When your non-Intelligence [Rom] personnel is facing a dilemma, he or she is attributes +1 and gains all skills on one of your [Rom] Intelligence personnel at this mission. This effect lasts until the end of that dilemma.',
    label: 'Attributes +1 and skills',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ affiliations: ['romulan'], notSkills: ['intelligence'] }],
    steps: [
      { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(1) },
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: {
                kind: 'atMission',
                test: [{ affiliations: ['romulan'], skills: ['intelligence'] }],
                text: 'one of your [Rom] Intelligence personnel at this mission',
              },
              take: { all: ['skills'] },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
