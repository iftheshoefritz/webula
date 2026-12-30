import { discardPileHolds } from '../../tableView';
import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier } from '../modifierAbilities';

// "When you have ten or more cards in your discard pile" (Mullibok Gnarled and Battered Old Tree, #2920).
const TEN_IN_DISCARD = discardPileHolds(10, { text: 'you have ten or more cards in your discard pile' });

export default defineCard('Mullibok Gnarled and Battered Old Tree', [
  // (#2920) "When you have ten or more cards" is read as a standing "While": the protection holds while the discard
  // pile holds ten cards (`discardPileHolds`), and the dilemma bot then ignores a stop or a kill of him by a dilemma
  // and does not choose him to be stopped: "When a card is selected to perform an action and that card cannot perform
  // that action, that action is ignored." (7. Execute Orders › Facing Dilemmas, p. 11) A stop by the failed attempt
  // is not by a dilemma, and still applies.
  modifier(
    'When you have ten or more cards in your discard pile, this personnel cannot be killed or stopped by dilemmas.',
    { while: TEN_IN_DISCARD },
    rowAt('self', 'self', { byDilemmas: { stop: true, kill: true } }, { condition: TEN_IN_DISCARD }),
  ),
]);
