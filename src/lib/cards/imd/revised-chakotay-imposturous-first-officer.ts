import { defineCard } from '../model';
import { preventAboutTo, presentWithSource } from '../../triggers/titles/aboutTo';

export default defineCard('Revised Chakotay Imposturous First Officer', [
  // The prevent is of one personnel's stop or kill (`preventsOne`), the one the use names among those present with
  // him; he is one of "your personnel present" himself (#2082). A title test reads the card title alone: "When you
  // name a card, you do so by card title only, not subtitle" (Glossary › naming cards, p. 18).
  preventAboutTo(
    'When one of your personnel present is about to be stopped or killed by a dilemma, you may discard a card titled {Chakotay} or Revised Chakotay from hand to prevent that.',
    'table',
    ['stop', 'kill'],
    (event, { view, source }) => event.cards.some((c) => presentWithSource(view, source, c.id)),
    [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ titles: ['chakotay', 'revised chakotay'] }],
          text: 'a card titled {Chakotay} or Revised Chakotay',
        },
      },
    ],
    { preventsOne: true },
  ),
]);
