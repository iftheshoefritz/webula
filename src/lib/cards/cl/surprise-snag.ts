import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { changeDraw, changeSpend } from '../../effectSteps';
import { toPlay } from '../../modifiers/builders';
import { drawDeckHolds } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';

export default defineCard('Surprise Snag', [
  // The play requirement (#2645), the cost of the trigger below: the rule check warns on a play while the draw deck holds
  // fewer than three cards, which the cost cannot pay (Play and Draw Cards › Paying Costs, p. 8: "You cannot play these
  // cards unless you pay all of their costs").
  modifier(
    'To play this interrupt, you must discard the top three cards of your deck.',
    PLAYED,
    toPlay(drawDeckHolds(3, { text: 'your deck must hold three cards to discard' })),
  ),
  // Rulebook v4, Glossary › attempting missions, p. 16: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
  // triggers process." (#2152)
  // The player's own dilemma pile: in a solo game the player draws for the opponent; in a bot game it would be the
  // bot's card, so the row does not listen there.
  // An interrupt: "All interrupt response actions are optional" (Glossary › actions › Response actions, p. 15), so
  // it is an optional offer from the hand; once played its effect is mandatory. Its play requirement, "To play this
  // interrupt, you must discard the top three cards of your deck.", is the use cost: the top three go
  // to the discard pile, and the use plays the interrupt (#2520).
  triggered(
    { when: 'attempt.aboutToDrawDilemmas' },
    triggerRow(
      'When you are about to draw dilemmas, draw one extra dilemma and spend one extra in total cost on dilemmas.',
      'hand',
      { kind: 'aboutToDrawDilemmas', where: (event) => event.bot !== true },
      [changeDraw(1), changeSpend(1)],
      {
        may: true,
        useCost: [{ kind: 'discard', of: { kind: 'drawDeckTop', count: 3 } }],
      },
    ),
  ),
]);
