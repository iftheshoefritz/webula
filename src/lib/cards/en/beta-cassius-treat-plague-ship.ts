import { defineCard } from '../model';
import { onThisCompleted, completedWithHere } from '../../triggers/events/missionCompleted';
import { fromCompletedMissionToDiscard } from '../../effectSteps';

// Beta Cassius (#2822): "your Medical personnel".
const MEDICAL_PERSONNEL = [{ types: ['personnel'], skills: ['medical'] }];

export default defineCard('Beta Cassius Treat Plague Ship', [
  // (#2822) Mandatory: one personnel with Medical at the mission, stopped ones too, in an away team or a crew. "Place"
  // is no kill. With none there the clause has no effect (Glossary › actions › Effects, p. 15), so nothing opens.
  onThisCompleted(
    "When you complete this mission, place one of your Medical personnel here in their owner's discard pile.",
    [fromCompletedMissionToDiscard(1, 'one of your Medical personnel', MEDICAL_PERSONNEL, { exactly: true })],
    { where: completedWithHere(MEDICAL_PERSONNEL) },
  ),
]);
