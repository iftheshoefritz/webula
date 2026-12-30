import { hasWholeIcon } from '../../modifiers/words';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { ONCE_PER_DILEMMA } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Agonizer', [
  // A prevent of the table (#2846, part 5a-1 of #2764), its source an equipment, offered on a dilemma's pending stop
  // of an unstopped personnel with both [AU] and [Pa] (`hasWholeIcon`), for the one the use names (`preventsOne`).
  // The text asks for no personnel present with the equipment. The cost stops another [AU][Pa] personnel of the
  // player's in the same away team or crew as that one, never him and never one who cannot be stopped
  // (`presentWithSubject`), as Precautionary Measures' does; once each dilemma (`ONCE_PER_DILEMMA`). "In the case of
  // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma." (Glossary › actions
  // › Response actions, p. 15)
  preventAboutTo(
    'When your [AU][Pa] personnel is about to be stopped by a dilemma, you may stop another [AU][Pa] personnel present to prevent that. You may do this only once each dilemma.',
    'table',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[au]') && hasWholeIcon(p, '[pa]');
      }),
    [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], allIcons: ['[au]', '[pa]'] }],
          text: 'another [AU][Pa] personnel present',
          presentWithSubject: true,
        },
      },
    ],
    { preventsOne: true, limit: ONCE_PER_DILEMMA },
  ),
]);
