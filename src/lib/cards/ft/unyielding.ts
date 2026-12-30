import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Unyielding', [
  // A response of the core (#2499, part A of #2474), offered on a dilemma's pending stop of an unstopped [Bor]
  // personnel, which it prevents for that one personnel (`preventsOne`); the others of the action are still stopped.
  // The cost places a [Bor] personnel of the hand on this event, as Security Drills' does: a card placed on an event
  // is not in play. "In the case of dilemmas, "prevent" response actions can be taken before or after any action of
  // the dilemma." (Glossary › actions › Response actions, p. 15) The VP printing shares the title, and the row.
  preventAboutTo(
    'When your [Bor] personnel is about to be stopped by a dilemma, you may place a [Bor] personnel from hand on this event to prevent that.',
    'core',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasAffiliation(p, 'borg');
      }),
    [
      {
        kind: 'place',
        of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'], affiliations: ['borg'] }], text: 'a [Bor] personnel from hand' },
        to: { kind: 'onThis' },
      },
    ],
    { preventsOne: true },
  ),
]);
