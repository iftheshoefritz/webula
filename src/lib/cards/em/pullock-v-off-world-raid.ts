import { shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { onThisCompleted } from '../../triggers/events/missionCompleted';

export default defineCard('Pullock V Off-World Raid', [
  // (#2822) "Each player": the opponent's half is not reachable on the solo table (#2242, #1758). The player's is each
  // such card of the discard pile, with no pick, then the shuffle.
  onThisCompleted(
    'When you complete this mission, each player may shuffle each Assault event and each Hand Weapon in their discard pile into their deck.',
    [
      {
        kind: 'take',
        of: {
          kind: 'eachFromSource',
          source: { kind: 'discardPile' },
          test: [
            { types: ['event'], keywords: ['assault'] },
            { types: ['equipment'], keywords: ['hand weapon'] },
          ],
          testText: 'Assault event and Hand Weapon',
        },
        to: { kind: 'drawDeck' },
      },
      shuffle(),
    ],
    { may: true },
  ),
]);
