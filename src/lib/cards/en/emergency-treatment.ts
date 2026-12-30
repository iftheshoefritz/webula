import { hasSkill } from '../../modifiers/words';
import { defineCard } from '../model';
import { preventAboutTo, unstoppedPersonnel, presentWithPersonnel } from '../../triggers/titles/aboutTo';

export default defineCard('Emergency Treatment', [
  // An interrupt (#2616, part 12a of #2361), offered from the hand on a dilemma's pending kill of an unstopped unique
  // personnel with another unstopped Medical personnel in his away team or crew (`presentWithPersonnel`: "a stopped
  // personnel is not present", `docs/ubiquitous-language.md` › "present with"). It has no cost. The use prevents that
  // one personnel's kill (`preventsOne`) and stops him in its place (`instead: 'stop'`), the card's effect: "Only the
  // word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17), and the
  // row is carried on a prevent, as Escape's is, so that the Resolve's re-play skips the kill. "In the case of
  // dilemmas, "prevent" response actions can be taken before or after any action of the dilemma. … All interrupt
  // response actions are optional." (Glossary › actions › Response actions, p. 15) The row quotes the whole text, one
  // clause of the card data, but "That dilemma's owner may draw three cards." is not modelled (#2443).
  preventAboutTo(
    "When your unique personnel is about to be killed by a dilemma, if your Medical personnel is present, that unique personnel is stopped instead. That dilemma's owner may draw three cards.",
    'hand',
    ['kill'],
    (event, { view }) =>
      event.cards.some((c) => {
        const p = unstoppedPersonnel(view, c.id);
        return !!p && p.unique && presentWithPersonnel(view, p.id, (m) => hasSkill(m, 'medical'));
      }),
    [],
    { preventsOne: true, instead: 'stop' },
  ),
]);
