import { defineCard } from '../model';
import { ONCE_PER_DILEMMA } from '../../useLimit';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Borg Queen Guardian of the Hive', [
  // A "While … facing a dilemma" action (#2085). A Drone is a personnel with the keyword Drone (67 rows of the card
  // data, every one a personnel), never a name: Seven of Nine Reclaimed Drone has none. The replace carries the
  // dilemma's pending effects to the replacement (Glossary › replace, p. 19, quoted in `src/lib/attemptAbilities`),
  // and "Place the Drone you replaced in their owner's discard pile" is part of the same step.
  usedInAttempt({
    text: "While this personnel is facing a dilemma, you may replace your Drone present with a Drone from your discard pile. Place the Drone you replaced in their owner's discard pile. You may do this only once each dilemma.",
    label: 'Replace a Drone',
    window: 'facingDilemma',
    limit: ONCE_PER_DILEMMA,
    steps: [{ kind: 'replace', keyword: 'Drone' }],
  }),
]);
