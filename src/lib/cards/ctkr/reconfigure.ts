import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Reconfigure', [
  // An interrupt of the hand (#2610), a "When … is facing a dilemma" one. The discard is the cost; a hand holds no
  // dilemma or mission, so its non-personnel cards are its ships, equipment, events and interrupts, as Pen Pals spells
  // them. The verb lose of one value the player names, a skill of `SKILLS` or a keyword of `KEYWORDS`, those someone of
  // the group has first, from the chosen [Bor] personnel and each [Bor] personnel present (Other Important Rules ›
  // Present, p. 13: the attempting group), every level of it: Glossary › modifications (p. 18), "4) Lose: Any effects
  // that completely remove an aspect of a card without regard to amount occur." A lost keyword changes what the
  // table's keyword readers see, not the printed-trait tests of offers.
  usedInAttempt({
    text: 'When your [Bor] personnel is facing a dilemma, discard a non-personnel card from hand to name a skill or keyword. That [Bor] personnel and each [Bor] personnel present loses the named skill or keyword until the end of the dilemma.',
    label: 'Lose a skill or keyword',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['borg'] }],
    cost: [
      {
        kind: 'discard',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['ship', 'equipment', 'event', 'interrupt'] }], text: 'a non-personnel card' },
      },
    ],
    steps: [
      {
        kind: 'lose',
        target: 'involved',
        of: { kind: 'oneOf', of: [{ kind: 'skill', exclude: [] }, { kind: 'keyword' }] },
        until: 'dilemma',
      },
    ],
  }),
]);
