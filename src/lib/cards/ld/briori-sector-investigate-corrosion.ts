import { defineCard } from '../model';
import { revealCards, mayShuffleHandIntoDeckUnless, draw } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { firstTurn } from '../../triggers/titles/turnStart';

export default defineCard('Briori Sector Investigate Corrosion', [
  // The reveal runs at the take and the log names the revealed cards: the solo table has no opponent to see them.
  // The shuffle and the draw are a stage of their own, which the player may skip, refused after an interrupt.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your first turn, you may reveal your hand. If you do not reveal an interrupt, you may shuffle your hand into your deck, then draw seven cards.',
      'mission',
      { kind: 'turnStarted', where: firstTurn },
      [revealCards({ kind: 'hand' }), mayShuffleHandIntoDeckUnless('interrupt'), draw(7)],
      { may: true },
    ),
  ),
]);
