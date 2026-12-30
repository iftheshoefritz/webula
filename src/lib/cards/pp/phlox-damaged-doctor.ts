import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Phlox Damaged Doctor', [
  // A prevent of the table (#2880, part 4b-1 of #2763), offered on a dilemma's pending kill of an unstopped personnel
  // present with him (`presentWithSource`) while he is at a mission with the region Delphic Expanse (`regions`), for
  // the one the use names (`preventsOne`). The text says neither "prevent" nor "instead", but its effect returns that
  // personnel to the hand, out of play, so the kill has nothing to act on: a prevent whose step is the return
  // (`eventSubject`). "Only the word "prevent" will prevent a dilemma effect from occurring in the first place"
  // (Glossary › instead, p. 17): an "instead" kill would still have occurred.
  preventAboutTo(
    "When a personnel present is about to be killed by a dilemma, if this personnel is at a Region: Delphic Expanse mission, you may return that personnel to his or her owner's hand.",
    'table',
    ['kill'],
    (event, { view, source }) => {
      const self = unstoppedPersonnel(view, source?.id);
      if (!self || !view.missions[self.missionIndex]?.regions.includes('delphic expanse')) return false;
      return event.cards.some((c) => !!unstoppedPersonnel(view, c.id) && presentWithSource(view, source, c.id));
    },
    [],
    { preventsOne: true, steps: [{ kind: 'return', of: { kind: 'eventSubject' } }] },
  ),
]);
