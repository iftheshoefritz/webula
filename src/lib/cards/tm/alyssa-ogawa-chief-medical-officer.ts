import { exchangePresentForSameCost } from '../../effectSteps';
import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Alyssa Ogawa Chief Medical Officer', [
  // (#2980) Worf First Officer's exchange, from the discard pile, of [AU] and [TNG] personnel, both icons: the original
  // goes to the discard pile (Glossary › exchange, p. 17). The pick of the incoming one is made before the cost is
  // paid, so it is a personnel of the discard pile before the discard, never one of the two cards of the cost.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma, you may discard two cards from hand to exchange your [AU][TNG] personnel present with an [AU][TNG] personnel who has the same cost from your discard pile.',
    label: 'Exchange an [AU][TNG] personnel',
    window: 'facingDilemma',
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2, text: 'two cards' } }],
    steps: [exchangePresentForSameCost('discardPile', ['[au]', '[tng]'], 'an [AU][TNG] personnel')],
  }),
]);
