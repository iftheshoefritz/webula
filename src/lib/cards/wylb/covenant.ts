import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Covenant', [
  // An interrupt of the hand (#2398). The cost is the verb remove from the game of a card of the discard pile, the
  // player's pick (`remove` of `fromDiscardPile`), and the copy reads the card it removed (`costCard`), on its printed
  // card: "do not place it in any discard pile" (Glossary › remove from the game, p. 19). The gain outlasts the dilemma,
  // "until the end of this mission attempt" (Glossary › attempting missions, 5.a, p. 16).
  usedInAttempt({
    text: 'When your [Baj] Treachery personnel is facing a dilemma, remove a [Baj] personnel in your discard pile from the game to make that Treachery personnel gain all skills and attributes on that [Baj] personnel removed from the game until the end of this mission attempt.',
    label: 'Gain skills and attributes',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ affiliations: ['bajoran'], skills: ['treachery'] }],
    cost: [
      {
        kind: 'remove',
        of: { kind: 'fromDiscardPile', test: [{ types: ['personnel'], affiliations: ['bajoran'] }], text: 'a [Baj] personnel' },
      },
    ],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [{ of: { kind: 'costCard', text: 'the [Baj] personnel removed from the game' }, take: { all: ['skills', 'attributes'] } }],
        },
        until: 'attempt',
      },
    ],
  }),
]);
