import { defineCard } from '../model';
import { limitPerDilemma } from '../../useLimit';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Sinaren', [
  // (#2919, part 2 of #2808) "When this personnel is facing a dilemma" opens at the moments of the facing (7. Execute
  // Orders › Facing Dilemmas, p. 11). A dilemma's requirements are its bold runs (Glossary › dilemmas, p. 17), and "You
  // meet an attribute requirement by totaling all your personnel remaining in the attempt" (Execute Orders › Checking
  // Mission Requirements, p. 12): each Integrity, Cunning and Strength requirement of the faced dilemma is 2 less until
  // that dilemma ends, offered while its requirements total one. "If you do": then it loses 5 points for each completed
  // mission (`perCompletedMission`), none with no mission completed. Once each dilemma.
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, you may reduce each attribute requirement of that dilemma by 2. If you do, lose 5 points for each completed mission you command. You may do this only once each dilemma.',
    label: 'Attribute requirements -2',
    window: 'facingDilemma',
    limit: limitPerDilemma(1),
    steps: [
      { kind: 'modify', of: { kind: 'dilemmaRequirementAttributes', attributes: ['Integrity', 'Cunning', 'Strength'] }, amount: -2 },
      { kind: 'score', points: -5, perCompletedMission: true },
    ],
  }),
]);
