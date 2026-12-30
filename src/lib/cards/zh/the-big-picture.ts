import { usedInAttempt } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('The Big Picture', [
  // An interrupt of the hand (#2599). "A dilemma that requires a skill": the replace is offered only while the faced
  // dilemma's requirements name one, and "that skill" is the player's pick among them. The cost destroys a Paranoia
  // event the player commands (`commanded`), to the discard pile.
  usedInAttempt({
    text: "When your Admiral is facing a dilemma that requires a skill, destroy your Paranoia event to replace all levels of that skill in that dilemma's requirements with 2 Treachery.",
    label: 'Replace a skill with 2 Treachery',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], keywords: ['admiral'] }],
    cost: [
      { kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['paranoia'] }], text: 'your Paranoia event' } },
    ],
    steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Treachery', level: 2 } }],
  }),
]);
