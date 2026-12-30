import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Azeni Meressa Resistance Spy', [
  // (#2977, 12a-2 of #2816) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
  // attempting missions, 3.h, p. 17), while the faced dilemma's requirements name a skill at two or more levels, as
  // the earlier changes of this dilemma left them. "Lose 5 points to …" is the cost (Glossary › actions, p. 15), so a
  // score of 0 offers nothing (Glossary › lose points, p. 17). One level of the picked skill goes from those
  // requirements until the end of that dilemma: "When a skill is lost (subtracted), only one level of that skill is
  // lost." (Glossary › skills, p. 19). It has no limit, so a second use may take a further level while two are left.
  usedInAttempt({
    text: "While this personnel is facing a dilemma that requires two or more levels of a skill, you may lose 5 points to subtract one level of that skill from that dilemma's requirements.",
    label: 'Subtract a level of a skill',
    window: 'facingDilemma',
    cost: [{ kind: 'score', points: -5 }],
    steps: [{ kind: 'modify', of: { kind: 'dilemmaRequirementSkill' }, amount: -1, atLeast: 2 }],
  }),
]);
