import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Ascertain', [
  // An interrupt of the hand (#2400): "When your Drone is facing a dilemma" opens at the moments of the facing. Its cost
  // is two steps in the order of the text: a card of the hand, then a stop of "that Drone", one of the player's Drones
  // facing the dilemma (`present`, the attempting group), which the player picks. Its effect is the verb replace on the
  // faced dilemma's requirements: the player picks one skill they name, and every level of it becomes 2 Programming
  // until the end of that dilemma.
  usedInAttempt({
    text: "When your Drone is facing a dilemma, discard a card from hand and stop that Drone to replace all levels of any one skill in that dilemma's requirements with 2 Programming.",
    label: 'Replace a skill with 2 Programming',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], keywords: ['drone'] }],
    cost: [
      { kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } },
      {
        kind: 'stop',
        of: { kind: 'yourPersonnel', test: [{ types: ['personnel'], keywords: ['drone'] }], text: 'that Drone', present: true },
      },
    ],
    steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Programming', level: 2 } }],
  }),
]);
