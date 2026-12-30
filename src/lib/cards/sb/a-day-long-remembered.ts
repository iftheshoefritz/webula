import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('A Day Long Remembered', [
  // An interrupt of the hand (#2401), offered for the whole attempt at a mission outside the Alpha Quadrant, one offer
  // per [Kli] personnel of the attempting group. The events of the core are counted when it is played.
  usedInAttempt({
    text: 'When your [Kli] personnel is attempting a non-[AQ] mission, he or she is attributes +1 for each Assault or Maneuver event in your core until the end of that mission attempt (limit +5).',
    label: 'Attributes +1 per Assault or Maneuver event',
    source: 'hand',
    mission: { where: (m) => m.quadrant !== 'a' },
    who: [{ types: ['personnel'], affiliations: ['klingon'] }],
    steps: [
      {
        kind: 'modify',
        target: 'chosenPersonnel',
        changes: PERSONNEL_PLUS(1),
        by: { perCoreCard: [{ types: ['event'], keywords: ['assault', 'maneuver'] }], max: 5 },
      },
    ],
  }),
]);
