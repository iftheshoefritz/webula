import { hasWholeIcon } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Dear Friends', [
  // An interrupt (#2617, part 12b of #2361), offered from the hand on a pending kill of an unstopped [DS9] personnel
  // by a dilemma whose printed cost is 3 or more (`dilemmaCost` of the event). The cost discards an [E] personnel from
  // the hand, and the use prevents that one personnel's kill (`preventsOne`).
  // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
  // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When a [DS9] personnel you command is about to be killed by a dilemma that costs 3 or more, discard an [E] personnel from hand to prevent that.',
    'hand',
    ['kill'],
    (event, { view }) =>
      (event.dilemmaCost ?? 0) >= 3 &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[ds9]');
      }),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], icons: ['[e]'] }], text: 'an [E] personnel' } }],
    { preventsOne: true },
  ),
]);
