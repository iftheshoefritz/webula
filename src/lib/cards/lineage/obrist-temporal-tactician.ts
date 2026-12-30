import { defineCard } from '../model';
import { shuffleHandIntoDeck, draw } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { firstTurn } from '../../triggers/titles/turnStart';
import { triggered } from '../actionAbilities';

export default defineCard('Obrist Temporal Tactician', [
  // A card in the hand (#2148): its use discards it, so the hand it shuffles in is the rest.
  triggered(
    { turn: 'start' },
    triggerRow(
      'At the start of your first turn, you may discard this card from hand to shuffle your hand into your deck, then draw six cards.',
      'hand',
      { kind: 'turnStarted', where: firstTurn },
      [shuffleHandIntoDeck(), draw(6)],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
