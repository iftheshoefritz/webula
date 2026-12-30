import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Roga Danar Decorated Subhadar', [
  // (#2961, part 8c-2 of #2767) A mandatory prevent of the table, his own (`self`), on a dilemma's pending place of
  // himself in a brig, while he is unstopped: "You cannot use the game text … of any of your personnel … that are
  // stopped" (Glossary › stopped, p. 20). "Some response actions are mandatory. These are written without the word
  // "may"" (Glossary › actions › Response actions, p. 15). The use places him on top of the draw deck in the brig's
  // place (`instead: 'topOfDeck'`), the card's place and not the dilemma's: "Only the word "prevent" will prevent a
  // dilemma effect from occurring in the first place" (Glossary › instead, p. 17); the row stays a prevent so that the
  // Resolve skips the brig for him. The table's personnel are the player's, so "his owner's deck" is the draw deck.
  // Only a dilemma's pending brig is an "about to" moment on the table: a brig by a card's own action gives no
  // `aboutTo` event.
  preventAboutTo(
    "When this personnel is about to be placed in a brig, place him on top of his owner's deck instead.",
    'table',
    ['brig'],
    (_event, { view, source }) => !!unstoppedPersonnel(view, source?.id),
    [],
    { self: true, may: false, instead: 'topOfDeck' },
  ),
]);
