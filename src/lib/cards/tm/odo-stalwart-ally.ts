import { hasTrait } from '../../modifiers/builders';
import { preventAboutTo, unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Odo Stalwart Ally', [
  // A prevent of the table (#2846, part 5a-1 of #2764), offered on a pending stop by a dilemma of a printed cost of 6
  // or more (`dilemmaCost` of the event) of at least one unstopped Dissident (the keyword, `hasTrait`) present with
  // him (`presentWithSource`). "Any number … prevent that" is the stop of those Dissidents alone (`preventsEach`):
  // the others of the action are still stopped. The cost discards a card with the keyword Decay ("Decay: 3." counts,
  // `downloadTakes`). "In the case of dilemmas, "prevent" response actions can be taken before or after any action of
  // the dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When any number of your Dissidents present are about to be stopped by a dilemma that costs 6 or more, you may discard a Decay card from hand to prevent that.',
    'table',
    ['stop'],
    (event, { view, source }) =>
      (event.dilemmaCost ?? 0) >= 6 &&
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && presentWithSource(view, source, p.id) && hasTrait(p, 'dissident');
      }),
    [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['decay'] }], text: 'a Decay card' } }],
    { preventsEach: true },
  ),
]);
