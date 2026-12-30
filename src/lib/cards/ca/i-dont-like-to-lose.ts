import { drawToSpend } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';

export default defineCard("I Don't Like to Lose", [
  // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
  // triggers process." (#2152)
  // The player's own dilemma pile: in a solo game the player draws for the opponent; in a bot game it would be the
  // bot's card, so the row does not listen there.
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When you are about to draw dilemmas, you may discard a card from hand to subtract up to three dilemmas from the number of dilemmas you may draw and add that same number to the total cost you may spend on dilemmas.',
      'core',
      { kind: 'aboutToDrawDilemmas', where: (event) => event.bot !== true },
      drawToSpend(3),
      { may: true, useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }] },
    ),
  ),
]);
