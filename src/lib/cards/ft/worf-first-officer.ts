import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';
import { exchangePresentForSameCost } from '../../effectSteps';

export default defineCard('Worf First Officer', [
  // (#2980) A "While … facing a dilemma" self row, offered at the moments of the facing (Execute Orders › Facing
  // Dilemmas, p. 11). The discard of two cards is the cost, what comes before "to" (Glossary › actions, p. 15), so the
  // two may not be the incoming personnel, and a match must stay in hand beside them. One offer per [TNG] personnel
  // present, himself too, with a [TNG] personnel of the hand of its printed cost; [TNG] is an icon. The original goes
  // to the hand, and the incoming one "joins the mission attempt in progress, and is stopped as the original personnel
  // would have been" (Glossary › exchange, p. 17).
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard two cards from hand to exchange a [TNG] personnel you own present with a [TNG] personnel who has the same cost from your hand.',
    label: 'Exchange a [TNG] personnel',
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2, text: 'two cards' } }],
    steps: [exchangePresentForSameCost('hand', ['[tng]'], 'a [TNG] personnel')],
  }),
]);
