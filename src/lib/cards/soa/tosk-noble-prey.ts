import { atHeadquartersMission } from '../../tableView';
import { losePoints } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

// "At the end of your turn" (#2189), mandatory: a `table` source is a personnel of the player's away team or crew,
// one they command, so "if you command this personnel" holds wherever the row is offered. The bot commands no ship,
// so "You may play this personnel at cost +1 aboard an opponent's ship" is not modelled. The score stops at 0.
export default defineCard('Tosk Noble Prey', [
  triggered(
    { turn: 'end' },
    triggerRow(
      'At the end of your turn, if you command this personnel and he is at a headquarters mission, lose 5 points.',
      'table',
      { kind: 'turnEnding' },
      [losePoints(5)],
      { condition: atHeadquartersMission() },
    ),
  ),
]);
