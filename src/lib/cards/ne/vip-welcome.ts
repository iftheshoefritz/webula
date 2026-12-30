import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { drawOnPlay, playedPersonnel } from '../../triggers/titles/play';

export default defineCard('VIP Welcome', [
  mustCommand('event', 3, '[TNG]'),
  // "Plays in your core." The player's own plays only (#1904).
  drawOnPlay(
    'When a player plays a personnel who costs 3 or more, he or she may draw a card.',
    'core',
    (event, { view }) => (playedPersonnel(event, view)?.cost ?? 0) >= 3,
  ),
]);
