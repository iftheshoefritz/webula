import { hasWholeIcon } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Worf Chief of Security', [
  // A prevent of the table (#2847, part 5a-2 of #2764), offered on a dilemma's pending stop of another unstopped [TNG]
  // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`). "Instead" is
  // modelled as Williams Starfleet Commander's cost: the use stops him (`stop` of `thisCard`), refused when he is
  // stopped, since the row's `instead: 'stop'` replaces the stop of the same personnel only. "Only the word "prevent"
  // will prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17). "In the case of
  // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary ›
  // actions › Response actions, p. 15)
  preventAboutTo(
    'When your [TNG] personnel present is about to be stopped by a dilemma, you may stop this personnel instead.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.id !== source?.id && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[tng]');
      }),
    [{ kind: 'stop', of: { kind: 'thisCard' } }],
    { preventsOne: true },
  ),
]);
