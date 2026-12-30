import { rowAt } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, ALWAYS } from '../modifierAbilities';

// (#2462) The grant of Lore The One's immunity to the attempting personnel the player commands but does not own, while
// she is unstopped and faces the dilemma with them. A player-owned personnel, she included, is stopped as usual.
// Queen's Borg Cube (#3068): a permission of the ship's own, read where a card begins an engagement
// (`engagementShipsOf`), that lifts "You cannot begin an engagement at a headquarters mission." (Other Important Rules
// › Engagements, p. 14) for this ship only.
export default defineCard("Queen's Borg Cube", [
  modifier(
    'You may use a card which begins an engagement to begin one involving this ship even if it is at a headquarters mission.',
    ALWAYS,
    rowAt('self', 'self', { hqEngagement: true }),
  ),
]);
