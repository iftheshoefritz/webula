import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { hasWholeIcon } from '../../modifiers/words';

export default defineCard('Dr. Crell Moset Medical Consultant Program', [
  // A prevent of the table (#2864, part 1 of #2805), offered on a dilemma's pending kill of an unstopped [Voy]
  // personnel present with him (`presentWithSource`), for the one the use names (`preventsOne`), whom the use stops in
  // its place (`instead: 'stop'`): "Only the word "prevent" will prevent a dilemma effect from occurring in the first
  // place" (Glossary › instead, p. 17); "instead" replaces the kill. The cost discards a [Voy] personnel of the hand
  // that shares no species with that personnel (`notSpeciesOfTarget`, read from the subject), so the use names him
  // first.
  preventAboutTo(
    'When your [Voy] personnel present is about to be killed by a dilemma, you may discard a [Voy] personnel of a different species from hand to stop that personnel instead.',
    'table',
    ['kill'],
    (event, { view, source }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && hasWholeIcon(p, '[voy]');
      }),
    [
      {
        kind: 'discard',
        of: {
          kind: 'fromHand',
          count: 1,
          test: [{ types: ['personnel'], icons: ['[voy]'] }],
          text: 'a [Voy] personnel of a different species',
          notSpeciesOfTarget: true,
        },
      },
    ],
    { preventsOne: true, instead: 'stop' },
  ),
]);
