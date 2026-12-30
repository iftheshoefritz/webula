import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Revised Neelix Hedgehog Ops Officer', [
  // (#2969, 10a-2 of #2842) A "While … facing a dilemma" action of his own, with no limit: each use pays its own cost.
  // The cost discards a card of either card title, read alone: "When you name a card, you do so by card title only,
  // not subtitle" (Glossary › naming cards, p. 18). "Each of your Treachery personnel present" is each unstopped one of
  // the attempting group with the skill on its printed card, Neelix too (`involved`), until the end of the dilemma.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard a card titled {Neelix} or Revised Neelix from hand to make each of your Treachery personnel present attributes +1 until the end of this dilemma.',
    label: 'Each Treachery attributes +1',
    window: 'facingDilemma',
    who: [{ types: ['personnel'], skills: ['treachery'] }],
    cost: [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ titles: ['neelix', 'revised neelix'] }],
          text: 'a card titled {Neelix} or Revised Neelix',
        },
      },
    ],
    steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) }],
  }),
]);
