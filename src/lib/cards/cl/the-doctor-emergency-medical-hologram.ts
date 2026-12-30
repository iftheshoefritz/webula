import { hasWholeIcon } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('The Doctor Emergency Medical Hologram', [
  // A prevent of the table (#2850), offered on a pending kill of an unstopped [Voy] personnel present with him
  // (`presentWithSource`) by a dilemma whose printed cost is 3 or more (`dilemmaCost` of the event), for that one
  // personnel (`preventsOne`). The cost discards two cards of the hand, and the use stops him in its place
  // (`instead: 'stop'`): "Only the word "prevent" will prevent a dilemma effect from occurring in the first place"
  // (Glossary › instead, p. 17). The FOW printing shares the title, and the row.
  preventAboutTo(
    'When your [Voy] personnel present is about to be killed by a dilemma that costs 3 or more, you may discard two cards from hand to stop that personnel instead.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      (event.dilemmaCost ?? 0) >= 3 &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[voy]') && presentWithSource(view, source, p.id);
      }),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 2, text: 'a card' } }],
    { preventsOne: true, instead: 'stop' },
  ),
]);
