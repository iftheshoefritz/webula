import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { mustCommand, modifier, FACING_DILEMMA } from '../modifierAbilities';
import { fromHandOnThis } from '../../effectSteps';
import { ordered } from '../effectAbilities';

export default defineCard('Watch Dog', [
  mustCommand('event', 3, '[AU][SF]'),
  // (#2516) "Order - Place an interrupt from hand on this event." A place, not a play: "When you "place" a card
  // somewhere in play … you have not "played" that card" (Glossary › play and place, p. 18), so the interrupt has no
  // effect and its own card is not destroyed. It goes on this event's `placedOn` while it is in the core, and the
  // order is not offered with no interrupt in hand.
  ordered({
    text: 'Place an interrupt from hand on this event.',
    cost: [],
    steps: [fromHandOnThis(1, 'an interrupt', [{ types: ['interrupt'] }])],
  }),
  // (#2517) A play source beside the hand: while the `facingDilemma` span holds, each interrupt placed on this event
  // in the core is offered as the same interrupt in the hand would be (`asIfInHandOf`), and its use plays it from
  // here to the discard pile. The card stays under the player's command where it was placed: "If a card you place on
  // an event comes from anywhere under a player's command, it remains under that player's command" (Glossary › play
  // and place, p. 18). The hand stays the hand: a cost or a count "from hand" never sees these cards.
  modifier(
    'While your personnel is facing a dilemma, you may play interrupts on this event as if they were in hand.',
    FACING_DILEMMA,
    rowAt('core', 'placedOn', { playFrom: 'allow' }, { words: 'you may play interrupts on this event as if they were in hand' }),
  ),
]);
