import { onThisCompleted } from '../../triggers/events/missionCompleted';
import { defineCard } from '../model';

export default defineCard('Monac Shipyards Honor the Fallen', [
  // (#2823) The removal of a personnel of the discard pile is the use's cost, paid before the effect; the effect is the
  // verb restore Range of each ship the player commands (`restoreRange`), so a ship that used none is unchanged.
  onThisCompleted(
    'When you complete this mission, you may remove a personnel in your discard pile from the game to restore all Range your ships have used this turn.',
    [{ kind: 'restoreRange', of: { kind: 'commandedShips', test: [{ types: ['ship'] }] } }],
    {
      may: true,
      useCost: [{ kind: 'remove', of: { kind: 'fromDiscardPile', test: [{ types: ['personnel'] }], text: 'a personnel' } }],
    },
  ),
]);
