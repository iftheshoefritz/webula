import { hasWholeIcon } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Kathryn Janeway Mindful Keeper', [
  // A prevent of the table (#2846, part 5a-1 of #2764), offered on a dilemma's pending stop of at least one unstopped
  // [Voy] personnel of a printed cost of 1 or less present with her (`presentWithSource`). "Any number … prevent
  // that" is the stop of those personnel alone (`preventsEach`): the others of the action are still stopped. The cost
  // stops her (`stop` of `thisCard`), refused when she is stopped; she costs 2, so she is never one of those she
  // prevents for. "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the
  // dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When any number of your [Voy] personnel present with a cost of 1 or less are about to be stopped by a dilemma, you may stop this personnel to prevent that.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[voy]') && p.cost <= 1;
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsEach: true },
  ),
]);
