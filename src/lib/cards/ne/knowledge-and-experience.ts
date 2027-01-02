import { mustCommandPersonnel } from '../../modifiers/builders';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { preventRevealed } from '../../triggers/titles/aboutTo';
import { facingPasses } from '../../triggers/events/dilemmaRevealed';

export default defineCard('Knowledge and Experience', [
  mustCommand('interrupt', 3, '[Bor]'),
  // (#2462) An interrupt, as Adapt's: a prevent of the whole revealed dilemma (`preventRevealed`), offered from the
  // hand while an unstopped personnel the player commands but does not own (`notOwned`, `ownerOf`) faces it and the
  // play's requirement holds. "Response actions triggered "when" personnel are "facing a dilemma" can only be used once
  // per dilemma." (Glossary › actions, p. 15) The cost loses 5 points, and the score never goes below 0; "If the cost to
  // play a card or perform an action requires the player to lose points and that player does not have any points,
  // that card cannot be played or that action cannot be taken." (Glossary › lose points, p. 17), so a score of 0
  // offers nothing (`costPayable`). The use removes the card from the game, not to the discard pile.
  preventRevealed(
    'When a personnel you command but do not own is facing a dilemma, lose 5 points to prevent and overcome that dilemma. Remove this interrupt from the game.',
    'hand',
    facingPasses((p) => p.notOwned === true),
    { may: true, useCost: [{ kind: 'score', points: -5 }], removeFromGame: true, condition: mustCommandPersonnel(3, '[Bor]') },
  ),
]);
