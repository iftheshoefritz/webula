import { changeDraw } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { triggered } from '../actionAbilities';

export default defineCard('Damar Useful Adjutant', [
  // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
  // triggers process." (#2152)
  // "subtract one from the number he or she can draw": the draw only, as the card reads; the total cost stays (the
  // owner's call on #2086, unlike I Don't Like to Lose, which names both). Solo or bot: the opponent draws.
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When an opponent is about to draw dilemmas, if this personnel is attempting a mission, you may discard a card from hand to subtract one from the number he or she can draw. You may do this only once each turn.',
      'table',
      { kind: 'aboutToDrawDilemmas', self: true },
      [changeDraw(-1)],
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }], limit: ONCE_EACH_TURN },
    ),
  ),
]);
