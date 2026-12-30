import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('The Founder is Wise', [
  // An interrupt of the hand (#2598), with no cost. Attributes +2 and the copy go to the same Vorta, until the end of
  // that dilemma; offered only while a Founder (the keyword) present gives a value (`gainPickable`).
  usedInAttempt({
    text: 'When your Vorta is facing a dilemma, he or she is attributes +2 and gains all skills on one of your Founders present. This effect lasts until the end of that dilemma.',
    label: 'Attributes +2 and skills',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ species: ['vorta'] }],
    steps: [
      { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2) },
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            {
              of: { kind: 'present', test: [{ keywords: ['founder'] }], text: 'one of your Founders present' },
              take: { all: ['skills'] },
            },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
