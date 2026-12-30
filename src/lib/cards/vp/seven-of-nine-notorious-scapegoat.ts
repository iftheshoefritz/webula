import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { downloadTakes, type DownloadTest } from '../../effectSteps';

// Seven of Nine Notorious Scapegoat's "a [NA] card": the affiliation, no icon (#2739), so a personnel or a ship.
const NON_ALIGNED_CARD: DownloadTest[] = [{ affiliations: ['non-aligned'] }];

export default defineCard('Seven of Nine Notorious Scapegoat', [
  // (#3071) A "may" row of the personnel on the table, offered at the start of the player's turn ("1. Start of Turn",
  // Turn Sequence, p. 8) while the hand holds a [NA] card. A place, no discard and no play (Glossary › play and place,
  // p. 18).
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your turn, you may place a [NA] card from hand on the bottom of your deck.',
      'table',
      { kind: 'turnStarted', where: (_event, { view }) => view.hand.some((c) => downloadTakes({ test: NON_ALIGNED_CARD }, c.row)) },
      [
        {
          kind: 'place',
          of: { kind: 'fromHand', count: 1, test: NON_ALIGNED_CARD, text: 'a [NA] card' },
          to: { kind: 'drawDeckBottom' },
        },
      ],
      { may: true },
    ),
  ),
]);
