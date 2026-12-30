import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { ONCE_PER_DILEMMA } from '../../useLimit';

export default defineCard('The Die Is Cast', [
  // A response of the core (#2504, part 1 of #2500), offered on a dilemma's pending stop of an unstopped [Car] or
  // [Rom] personnel at a [GQ] mission: the personnel's own slot, the mission of the attempt, as the source is in the
  // core. It prevents the stop for that one personnel (`preventsOne`). The cost is the player's choice of the top two
  // cards of the draw deck, all or nothing, or an event from hand; an option that cannot be paid is not offered.
  // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
  // (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    'When your [Car] personnel or [Rom] personnel is about to be stopped by a dilemma at a [GQ] mission, you may discard the top two cards of your deck (or an event from hand) to prevent that. You may do this only once each dilemma.',
    'core',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && (hasAffiliation(p, 'cardassian') || hasAffiliation(p, 'romulan')) && view.missions[p.missionIndex]?.quadrant === 'g';
      }),
    [
      {
        kind: 'discard',
        of: {
          kind: 'fromHandChoice',
          options: [
            { count: 2, text: 'the top two cards of your deck', drawDeckTop: true },
            { count: 1, test: [{ types: ['event'] }], text: 'an event' },
          ],
        },
      },
    ],
    { preventsOne: true, limit: ONCE_PER_DILEMMA },
  ),
]);
