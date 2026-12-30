import { rowAt, qelPohRange } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard("I.K.S. Qel'Poh H.M.S. Bounty", [
  modifier(
    'While you command two missions that are worth 40 points or more, this ship is Range +2.',
    WHILE,
    rowAt('self', 'self', { range: qelPohRange }),
  ),
]);
