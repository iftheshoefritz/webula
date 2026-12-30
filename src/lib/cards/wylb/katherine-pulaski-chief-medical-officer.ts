import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';
import { shuffle } from '../../effectSteps';

export default defineCard('Katherine Pulaski Chief Medical Officer', [
  // A prevent of the table (#2880, part 4b-1 of #2763), offered on a dilemma's pending kill of unstopped personnel
  // present with her (`presentWithSource`), for each of them (`preventsEach`, "any number of … each of those"). The use
  // places them into the draw deck (`eventSubject`) and shuffles it: out of play, the kill has nothing to act on. "Only
  // the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17), so
  // the row prevents the kill and its steps are the "instead".
  preventAboutTo(
    'When any number of your personnel present are about to be killed by a dilemma, you may shuffle each of those personnel into your deck instead.',
    'table',
    ['kill'],
    (event, { view, source }) => event.cards.some((c) => !!unstoppedPersonnel(view, c.id) && presentWithSource(view, source, c.id)),
    [],
    {
      preventsEach: true,
      steps: [
        { kind: 'place', of: { kind: 'selected', of: { kind: 'eventSubject' }, text: 'those personnel' }, to: { kind: 'drawDeck' } },
        shuffle(),
      ],
    },
  ),
]);
