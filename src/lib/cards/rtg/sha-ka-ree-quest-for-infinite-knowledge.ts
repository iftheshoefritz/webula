import { defineCard } from '../model';
import { chooseOne } from '../../effectSteps';
import { onThisCompleted } from '../../triggers/events/missionCompleted';

export default defineCard('Sha Ka Ree Quest for Infinite Knowledge', [
  // (#2822) "Unless" is a choice: the ship's removal, offered only while the discard pile holds one, or the lower worth.
  // The table scores a mission's points by hand, and the score never goes below 0, so a loss of 10 points here would be
  // lost when the player adds the 50 after it. The option names the points to add instead, and changes nothing.
  onThisCompleted(
    'When your personnel complete this mission, it is worth 10 less points unless you remove a ship in your discard pile from the game.',
    [
      chooseOne(
        {
          text: 'remove a ship in your discard pile from the game (this mission is worth 50 points)',
          cost: [{ kind: 'remove', of: { kind: 'fromDiscardPile', test: [{ types: ['ship'] }], text: 'a ship' } }],
          steps: [],
        },
        { text: 'make this mission worth 10 less points (add 40 to your score, not 50)', steps: [] },
      ),
    ],
  ),
]);
