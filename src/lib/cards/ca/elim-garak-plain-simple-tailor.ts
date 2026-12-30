import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Elim Garak Plain, Simple Tailor', [
  // A prevent of his own pending kill by a dilemma (#2880, part 4b-1 of #2763), `self`. The cost discards a personnel
  // from the hand, and the use takes him into the hand (`eventSubject`, himself): out of play, the kill has nothing to
  // act on. "Only the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary ›
  // instead, p. 17), so the row prevents the kill and its step is the "instead".
  preventAboutTo(
    'When this personnel is about to be killed by a dilemma, you may discard a personnel from hand to take this personnel into your hand instead.',
    'self',
    ['kill'],
    (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }], text: 'a personnel' } }],
    { self: true, steps: [{ kind: 'return', of: { kind: 'eventSubject' } }] },
  ),
]);
