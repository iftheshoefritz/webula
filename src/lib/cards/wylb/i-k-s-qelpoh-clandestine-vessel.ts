import { rowAt, qelPohRange, qelPohCaptive, weaponsAndShields } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

export default defineCard("I.K.S. Qel'Poh Clandestine Vessel", [
  modifier(
    'While you command two missions that are worth 40 points or more, this ship is Range +2. While you have a captive, this ship is attributes +2.',
    WHILE,
    rowAt('self', 'self', { range: (c) => qelPohRange(c) + qelPohCaptive(c), ...weaponsAndShields(qelPohCaptive) }),
  ),
]);
