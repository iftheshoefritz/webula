import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Interspatial Fissures', [
  // An interrupt of the hand (#2598), a "While" one, offered at the moments of the facing. "Present with three [Voy]
  // Treachery personnel" counts the unstopped personnel of the group other than the target (`targetPresentWith`), at
  // least three, read on their printed cards (Other Important Rules › Present, p. 13). The cost discards any other card
  // of the hand; the skill is the player's pick among those of a Treachery personnel present, as the table reads them.
  usedInAttempt({
    text: 'While your personnel present with three [Voy] Treachery personnel is facing a dilemma, you may discard a card from hand to make that personnel gain a skill from a Treachery personnel present until the end of that dilemma.',
    label: 'Gain a skill',
    window: 'facingDilemma',
    source: 'hand',
    targetPresentWith: [{ count: 3, test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }] }],
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }],
    steps: [
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: {
          kind: 'copy',
          from: [
            { of: { kind: 'present', test: [{ skills: ['treachery'] }], text: 'a Treachery personnel present' }, take: { one: 'skill' } },
          ],
        },
        until: 'dilemma',
      },
    ],
  }),
]);
