import { defineCard } from '../model';
import { discardACard } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Tekeny Ghemor Prominent Official', [
  whenPlayed('When you play this personnel, discard a card from hand.', discardACard()),
  // A prevent of his own stop (#2847, part 5a-2 of #2764), as Relam's (`self`). "Only the word "prevent" will prevent
  // a dilemma effect from occurring in the first place" (Glossary › instead, p. 17), and the row's `instead: 'stop'`
  // replaces the stop of the same personnel only, so the stop of the other personnel is the use's cost, as
  // Precautionary Measures' is: a Dissident of the player's in his away team or crew, never him and never one who
  // cannot be stopped (`presentWithSubject`), read from him as the one the use is for (`preventsOne`, whose sole
  // candidate a `self` row makes him). "In the case of dilemmas, "prevent" response actions can be taken before or
  // after any action of the dilemma." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When this personnel is about to be stopped by a dilemma, you may stop your Dissident present instead.',
    'self',
    ['stop'],
    (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
    [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], keywords: ['dissident'] }],
          text: 'your Dissident present',
          presentWithSubject: true,
        },
      },
    ],
    { self: true, preventsOne: true },
  ),
]);
