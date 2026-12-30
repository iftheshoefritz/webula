import { hasWholeIcon } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Precautionary Measures', [
  // An interrupt (#2621, batch 13a of #2361), offered from the hand on a dilemma's pending stop of an unstopped
  // personnel with the whole icon [DS9]. It prevents that one personnel's stop (`preventsOne`). The cost stops one of
  // the player's unstopped [E] personnel in the same away team or crew as that personnel, never him, and one who can
  // be stopped (`presentWithSubject`): with two [DS9] personnel in the action, the player names the one first, and the
  // cost's candidates follow from him. "In the case of dilemmas, "prevent" response actions can be taken before or
  // after any action of the dilemma. … All interrupt response actions are optional." (Glossary › actions › Response
  // actions, p. 15) "If you meet all the requirements and pay all the costs for taking an action, you may take that
  // action" (Glossary › actions › Effects, p. 15): with no [E] personnel present, it is not offered.
  preventAboutTo(
    'When your [DS9] personnel is about to be stopped by a dilemma, stop one of your [E] personnel present to prevent that.',
    'hand',
    ['stop'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && hasWholeIcon(p, '[ds9]');
      }),
    [
      {
        kind: 'stop',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], icons: ['[e]'] }],
          text: 'one of your [E] personnel present',
          presentWithSubject: true,
        },
      },
    ],
    { preventsOne: true },
  ),
]);
