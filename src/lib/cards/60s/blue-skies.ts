import { defineCard } from '../model';
import { costRule } from '../costAbilities';
import { withRows, onLimit } from '../../costModels/rows';

export default defineCard('Blue Skies', [
  // Blue Skies (#1826): "To play this event, you must command three [Rom] Dissidents or three [TNG] Dissidents.
  // Plays in your core. You cannot spend more than seven counters during your turn. At the end of an opponent's
  // Play and Draw Cards segment, if they spent eight or more counters, score 5 points." The counters count in
  // play and draw only, so "during your turn" caps the same limit as Code of the Ushaan. The condition of play
  // is not checked, and the points wait for the opponent's counters (#1758).
  costRule(
    'You cannot spend more than seven counters during your turn.',
    withRows({ title: 'Blue Skies', family: 'limit' }, onLimit('core', { cap: () => ({ amount: 7, reason: 'in your core' }) })),
  ),
]);
