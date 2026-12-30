import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { ONCE_PER_GAME } from '../../useLimit';
import { triggered } from '../actionAbilities';

export default defineCard('Unexpected Difficulties', [
  // "Plays in your core." The bot uses it from its deck with no card on the table, when it drew 4 or more and no
  // stack can fail the attempt (`botPolicy`, read by `botRedraws`), and returns them to the bottom, face up. It does
  // so once a game (`ONCE_PER_GAME`, #2113): the use destroys the event, and the table keeps no copy of the bot's
  // deck to count. The use is counted from the log, by the `trigger` of the `botAttempt` entry.
  triggered(
    { when: 'attempt.drawnDilemmas' },
    triggerRow(
      'When you have drawn dilemmas, you may destroy this event to return them to your dilemma pile and draw an equal number of dilemmas.',
      'botDeck',
      { kind: 'dilemmasDrawn', where: (event) => event.bot === true },
      [{ kind: 'botRedrawDilemmas' }],
      {
        may: true,
        useCost: [{ kind: 'destroy', of: { kind: 'thisCard' } }],
        limit: ONCE_PER_GAME,
        botPolicy: { minDrawn: 4, mode: 'cannot-fail' },
      },
    ),
  ),
]);
