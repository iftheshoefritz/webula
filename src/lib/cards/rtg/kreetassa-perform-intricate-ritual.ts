import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { downloadEach, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { firstTurn } from '../../triggers/titles/turnStart';

export default defineCard('Kreetassa Perform Intricate Ritual', [
  // A download goes to the hand (Play and Draw Cards › Important Game Terms, p. 9), and the card text then places
  // one Ritual in the core and discards the other: the first card the player picks goes into the core (`each`, #2320).
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your first turn, you may download up to two Rituals. Place one in your core and discard the other.',
      'mission',
      { kind: 'turnStarted', where: firstTurn },
      [
        downloadEach(
          2,
          'up to two Rituals',
          [{ keywords: ['ritual'] }],
          [{ to: { kind: 'core' } }, { to: { kind: 'discardPile' } }],
          'then place the first you pick in your core and discard the other',
        ),
        shuffle(),
      ],
      { may: true },
    ),
  ),
]);
