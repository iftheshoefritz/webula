import { defineCard } from '../model';
import { hasWholeIcon } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';

export default defineCard('Odo Vigilant Staffer', [
  // A prevent of the table (#2851), offered on a dilemma's pending kill of an unstopped [Pa] personnel present with him
  // (`presentWithSource`), not his own, for that one personnel (`preventsOne`). The cost returns him to his owner's
  // hand. "You may play this personnel aboard your [TOS] ship" is not modelled here.
  preventAboutTo(
    "When your [Pa] personnel present is about to be killed by a dilemma, you may return this personnel to his owner's hand to prevent that.",
    'table',
    ['kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && hasWholeIcon(p, '[pa]') && presentWithSource(view, source, p.id);
      }),
    [{ kind: 'return', of: { kind: 'thisCard' } }],
    { preventsOne: true },
  ),
]);
