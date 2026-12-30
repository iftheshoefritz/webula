import { fromDiscardToHand } from '../../effectSteps';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('U.S.S. Phoenix Wayward Starship', [
  // (#2197) After the stop of 5.c (Glossary › attempting missions, p. 16). The cost goes first, so the three
  // discarded cards may be the [TNG] card taken.
  triggered(
    { when: 'attempt.failed' },
    triggerRow(
      'When your personnel fail a mission attempt at a space mission, if this ship is at that mission, you may discard the top three cards of your deck to take a [TNG] card in your discard pile into hand. You may do this only once each turn.',
      'table',
      { kind: 'attemptFailed', mission: { type: 's' }, where: (event, { sourceSlot }) => sourceSlot?.index === event.missionIndex },
      [fromDiscardToHand(1, '[TNG] card', [{ icons: ['[tng]'] }])],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }], limit: ONCE_EACH_TURN },
    ),
  ),
]);
