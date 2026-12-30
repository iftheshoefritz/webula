import { defineCard } from '../model';
import { preventAboutTo, presentWithPersonnel } from '../../triggers/titles/aboutTo';
import { hasSkill } from '../../modifiers/words';

export default defineCard('Genetronic Treatment', [
  // An interrupt (#2616, part 12a of #2361), offered from the hand on a dilemma's pending kill of an unstopped
  // personnel with another unstopped Medical personnel in his away team or crew (`presentWithPersonnel`: "a stopped
  // personnel is not present", `docs/ubiquitous-language.md` › "present with"). It has no cost. The use prevents that
  // one personnel's kill (`preventsOne`) and stops him in its place (`instead: 'stop'`): "Only the word "prevent" will
  // prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17). "In the case of dilemmas,
  // "prevent" response actions can be taken before or after any action of the dilemma. … All interrupt response
  // actions are optional." (Glossary › actions › Response actions, p. 15) The row quotes the whole text, one clause of
  // the card data, but "Then you may discard the top card of your deck to shuffle this interrupt into your deck." is
  // not modelled: the use plays the interrupt to the discard pile, and no row offers an optional follow-up that sends
  // the played interrupt elsewhere.
  preventAboutTo(
    'When one of your personnel is about to be killed by a dilemma, if he or she is present with a Medical personnel, stop that personnel instead. Then you may discard the top card of your deck to shuffle this interrupt into your deck.',
    'hand',
    ['kill'],
    (event, { view }) => event.cards.some((c) => presentWithPersonnel(view, c.id, (m) => hasSkill(m, 'medical'))),
    [],
    { preventsOne: true, instead: 'stop' },
  ),
]);
