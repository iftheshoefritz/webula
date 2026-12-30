import { hasTrait } from '../../modifiers/builders';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('The Order of Things', [
  // An interrupt (#2617, part 12b of #2361), offered from the hand on a dilemma's pending kill of an unstopped Founder
  // (a keyword or a species, `hasTrait`) or Vorta. The only "about to be killed" the table
  // emits is a dilemma's pending kill (`aboutToEventOf`): on the solo table nothing else kills the player's personnel
  // through a pending action, so the row listens to that one only.
  // The cost kills one of the player's unique Jem'Hadar in the same away team or crew as the personnel the player names
  // (`presentWithSubject`), and the use prevents that one personnel's kill (`preventsOne`). With no such Jem'Hadar it
  // is not offered: "If you meet all the requirements and pay all the costs for taking an action, you may take that
  // action" (Glossary › actions › Effects, p. 15).
  // "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All
  // interrupt response actions are optional." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    "When your Founder or Vorta is about to be killed, kill your unique Jem'Hadar present with him or her to prevent that.",
    'hand',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && (hasTrait(p, 'founder') || hasTrait(p, 'vorta'));
      }),
    [
      {
        kind: 'kill',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], species: ["jem'hadar"], unique: true }],
          text: "your unique Jem'Hadar present",
          presentWithSubject: true,
        },
      },
    ],
    { preventsOne: true },
  ),
]);
