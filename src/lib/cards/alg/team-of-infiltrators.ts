import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Team of Infiltrators', [
  // An interrupt of the hand (#2609), as Team of Ambassadors: "your Infiltrator" is a personnel facing the dilemma with
  // the keyword Infiltrator, and "if he or she is present with two Infiltrators" is `presentWith` of three: a hand row's
  // card is not in the group, so its count takes in every personnel there, the facing Infiltrator too. Other Important
  // Rules › Present, p. 13: "This word is a way one personnel or equipment card refers to other personnel and equipment
  // cards." Each Integrity or Strength requirement is met by the Cunning total instead, until the end of that dilemma.
  usedInAttempt({
    text: 'When your Infiltrator is facing a dilemma, if he or she is present with two Infiltrators, meet Integrity and Strength requirements of that dilemma using Cunning instead.',
    label: 'Meet Integrity and Strength with Cunning',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], keywords: ['infiltrator'] }],
    presentWith: { count: 3, test: [{ types: ['personnel'], keywords: ['infiltrator'] }] },
    steps: [
      {
        kind: 'replace',
        of: { kind: 'dilemmaRequirementAttributes', attributes: ['Integrity', 'Strength'] },
        with: { attribute: 'Cunning' },
      },
    ],
  }),
]);
