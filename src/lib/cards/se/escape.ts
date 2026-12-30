import { defineCard } from '../model';
import { preventAboutTo } from '../../triggers/titles/aboutTo';

export default defineCard('Escape', [
  // An interrupt (#2083), offered from the hand on a dilemma's pending kill or brig of the attempting personnel. In a
  // bot game the `brig` op places them in the bot's brig, "an opponent's brig". It prevents the whole action, "any
  // number of your personnel", and stops them in its place (`instead`), as Escape's effect, not the dilemma's. "Only
  // the word "prevent" will prevent a dilemma effect from occurring in the first place" (Glossary › instead, p. 17), so
  // the kill counts as not performed. The random card
  // is rolled on the page (`withShuffleOrders`), and the use plays Escape to the discard pile. "All interrupt response
  // actions are optional." (Glossary › actions › Response actions, p. 15)
  preventAboutTo(
    "When any number of your personnel facing a dilemma are about to be killed or placed in an opponent's brig, discard a random card from hand to prevent that. Those personnel are stopped instead.",
    'hand',
    ['kill', 'brig'],
    () => true,
    [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
    { instead: 'stop' },
  ),
]);
