import { hasTrait } from '../../modifiers/builders';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Rayna Kapec Developing Android', [
  // A prevent of the table (#2847, part 5a-2 of #2764), offered on a dilemma's pending stop or kill of an unstopped
  // non-Android personnel present with her (the species or the keyword, `hasTrait`; `presentWithSource`), for the
  // one the use names (`preventsOne`); she is an Android, so never one of them. The cost discards two Android
  // personnel of the hand. "In the case of dilemmas, "prevent" response actions can be taken before or after any
  // action of the dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your non-Android personnel present is about to be stopped or killed by a dilemma, you may discard two Android personnel from hand to prevent that.',
    'table',
    ['stop', 'kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && !hasTrait(p, 'android');
      }),
    [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 2,
          test: [
            { types: ['personnel'], species: ['android'] },
            { types: ['personnel'], keywords: ['android'] },
          ],
          text: 'two Android personnel',
        },
      },
    ],
    { preventsOne: true },
  ),
]);
