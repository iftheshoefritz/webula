import { mustCommandPersonnel } from '../../modifiers/builders';
import { hasKeyword } from '../../modifiers/words';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Slithering Escape', [
  // The play requirement (#2616): the rule check warns on a play without it, and the prevent is offered only while it
  // holds.
  mustCommand('interrupt', 3, '[Dom]'),
  // An interrupt (#2616, part 12a of #2361), offered from the hand on a dilemma's pending kill of an unstopped
  // Infiltrator (the keyword). The cost discards a random card of the hand, rolled on the page (`withShuffleOrders`),
  // and the use prevents that one personnel's kill (`preventsOne`). "In the case of dilemmas, "prevent" response
  // actions can be taken before or after any action of the dilemma. … All interrupt response actions are optional."
  // (Glossary › actions › Response actions, p. 15) "Captured" is not modelled: no dilemma of the table captures. The
  // only "about to be killed" the table emits is a dilemma's pending kill, so the row listens to that one only.
  preventAboutTo(
    'When your Infiltrator is about to be captured or killed, you may discard a random card from hand to prevent that.',
    'hand',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasKeyword(p, 'infiltrator');
      }),
    [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
    { preventsOne: true, condition: mustCommandPersonnel(3, '[Dom]') },
  ),
]);
