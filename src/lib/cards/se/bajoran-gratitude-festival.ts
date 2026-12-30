import { removeFromDiscardUpTo, drawPerPick } from '../../effectSteps';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Bajoran Gratitude Festival', [
  mustCommand('event', 3, '[Baj]'),
  // (#2543) Glossary › remove from the game, p. 19: a removed card "is no longer in play" and no card may return
  // it. "Up to four": the player picks 0 to 4 cards of the discard pile, and draws as many (`perPick`), so a
  // pick of none draws none.
  resolvedAs(
    'To play this event, you must command three [Baj] personnel. Remove up to four cards in your discard pile from the game, then draw an equal number of cards. Destroy this event.',
    [removeFromDiscardUpTo(4), drawPerPick()],
  ),
]);
