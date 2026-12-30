import { hasWholeIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Medical Teams', [
  // A response of the core (#2505, part 2 of #2500), offered on a dilemma's pending kill of an unstopped [DS9]
  // personnel: that one personnel (`preventsOne`) is placed on this event in place of the kill, out of play. "Instead"
  // replaces the kill and does not prevent it (Glossary › instead, p. 17), but the row is carried on a prevent, as
  // Escape's "stopped instead" is, so that the Resolve's re-play skips the kill for that personnel. "In the case of
  // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary ›
  // actions › Response actions, p. 15)
  preventAboutTo(
    'When your [DS9] personnel is about to be killed by a dilemma, you may place him or her on this event instead.',
    'core',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[ds9]');
      }),
    [],
    { preventsOne: true, instead: 'placeOnThis' },
  ),
  // (#2959) Heard on a destroy of this event in the core (`destroyThis`, `destroyEvents`), which sends the cards placed
  // on it to the discard pile with it ("Destroy … means that the card comes from in play", Play and Draw Cards ›
  // Important Game Terms, p. 9); the destroy records them, and the place takes the personnel among them out of the
  // discard pile, on the first headquarters destination (`headquartersDestinationsOf`). "Decay: 3." is not modelled, so
  // only another card's destroy is heard.
  triggered(
    { when: 'cards.destroyed' },
    triggerRow(
      'When this event is destroyed, you may place each personnel here at your headquarters mission.',
      'self',
      { kind: 'destroyed', self: true },
      [
        {
          kind: 'place',
          of: { kind: 'selected', of: { kind: 'wasOnThis', test: [{ types: ['personnel'] }] }, text: 'each personnel here' },
          to: { kind: 'headquarters' },
        },
      ],
      { may: true },
    ),
  ),
]);
