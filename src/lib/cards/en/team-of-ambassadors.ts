import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Team of Ambassadors', [
  // An interrupt of the hand (#2609): "When your Diplomacy personnel is facing a dilemma" opens at the moments of the
  // facing, while one of the personnel facing it has Diplomacy. Its effect is the attribute form of the verb replace on
  // the faced dilemma's requirements: each Cunning or Strength requirement is met by the Integrity total instead, until
  // the end of that dilemma. Execute Orders › Checking Mission Requirements, p. 12: "You meet an attribute requirement
  // by totaling all your personnel remaining in the attempt." It is offered while the dilemma's requirements (its bold
  // runs, Glossary › dilemmas, p. 17) total Cunning or Strength.
  usedInAttempt({
    text: 'When your Diplomacy personnel is facing a dilemma, meet Cunning and Strength requirements of that dilemma using Integrity instead.',
    label: 'Meet Cunning and Strength with Integrity',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], skills: ['diplomacy'] }],
    steps: [
      {
        kind: 'replace',
        of: { kind: 'dilemmaRequirementAttributes', attributes: ['Cunning', 'Strength'] },
        with: { attribute: 'Integrity' },
      },
    ],
  }),
]);
