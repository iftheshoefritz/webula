import { fromCompletedMissionToDiscard, scorePerPick } from '../../effectSteps';
import { defineCard } from '../model';
import { onThisCompleted, completedWithAboard } from '../../triggers/events/missionCompleted';

// Cardassian Outskirts (#2822): "your Hand Weapons", equipment with the keyword.
const HAND_WEAPON = [{ types: ['equipment'], keywords: ['hand weapon'] }];

export default defineCard('Cardassian Outskirts Kressari Rendezvous', [
  // (#2822) 0 to 3 of the equipment aboard the ship whose crew completed it, then 5 points for each. "Place" is no
  // discard and no destroy. Offered only with a Hand Weapon aboard that ship.
  onThisCompleted(
    "When you complete this mission, you may place up to three of your Hand Weapons aboard the completing ship in their owners' discard piles. Score 5 points for each.",
    [fromCompletedMissionToDiscard(3, 'up to three Hand Weapons', HAND_WEAPON, { aboardCompletingShip: true }), scorePerPick(5)],
    { may: true, where: completedWithAboard(HAND_WEAPON) },
  ),
]);
