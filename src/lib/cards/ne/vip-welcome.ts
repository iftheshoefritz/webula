import { draw } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { playedPersonnel } from '../../triggers/events/play';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';

export default defineCard('VIP Welcome', [
  mustCommand('event', 3, '[TNG]'),
  // "Plays in your core." The player's own plays only (#1904).
  triggered(
    { when: 'play.played' },
    triggerRow(
      'When a player plays a personnel who costs 3 or more, he or she may draw a card.',
      'core',
      { kind: 'played', where: (event, { view }) => (playedPersonnel(event, view)?.cost ?? 0) >= 3 },
      [draw(1, { may: true })],
      { may: true },
    ),
  ),
]);
