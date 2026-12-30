import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';

export default defineCard('Williams Starfleet Commander', [
  // A prevent of the table (#2846, part 5a-1 of #2764), offered on a dilemma's pending stop of another unstopped [SF]
  // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`). The cost stops him
  // (`stop` of `thisCard`). "If this personnel is facing a dilemma" holds by itself: only a dilemma's pending action
  // raises a pending "about to be stopped" (`preventAboutTo`), and a personnel present with one it takes is in the
  // group that faces it; the stop of a failed attempt (5.c) comes after the facing and is not heard. "In the case of
  // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions
  // › Response actions, p. 15)
  preventAboutTo(
    'When your [SF] personnel present is about to be stopped, if this personnel is facing a dilemma, you may stop this personnel to prevent that.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasAffiliation(p, 'starfleet');
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsOne: true },
  ),
]);
