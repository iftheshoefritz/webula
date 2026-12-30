import { defineCard } from '../model';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Dukat Anjohl Tennan', [
  // (#2963, 9a-2 of #2795) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
  // attempting missions, 3.h, p. 17). The cost removes a personnel of the discard pile from the game, the player's
  // pick, as Covenant's: "do not place it in any discard pile" (Glossary › remove from the game, p. 19). The change
  // outlasts the dilemma, "until the end of this mission attempt". No limit: each use pays its own cost.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may remove an Anthropology or Leadership personnel in your discard pile from the game to make this personnel attributes +1 until the end of this mission attempt.',
    label: 'Attributes +1',
    window: 'facingDilemma',
    cost: [
      {
        kind: 'remove',
        of: {
          kind: 'fromDiscardPile',
          test: [{ types: ['personnel'], skills: ['anthropology', 'leadership'] }],
          text: 'an Anthropology or Leadership personnel',
        },
      },
    ],
    steps: [{ kind: 'modify', target: 'self', changes: PERSONNEL_PLUS(1), until: 'attempt' }],
  }),
]);
