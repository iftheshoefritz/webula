import { usedInAttempt } from '../actionAbilities';
import { firstCompletedMissionWas } from '../../tableView';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Charles Tucker III Chief Engineer', [
  // (#2977, 12a-2 of #2816) A "While … facing a dilemma" action, offered at the moments of the facing (Glossary ›
  // attempting missions, 3.h, p. 17), while the first mission of the effective log's completions was a space one
  // (`firstCompletedMissionWas`); with none completed it does not hold. The cost is what comes before "to" (Glossary ›
  // actions, p. 15): stopping him. The replace is Perilous Proposal's verb, the player's pick of a skill the faced
  // dilemma's requirements name, until the end of that dilemma.
  usedInAttempt({
    text: "While this personnel is facing a dilemma and the first mission you completed this game was a space mission, you may stop this personnel to replace all levels of any one skill in that dilemma's requirements with 2 Engineer. You may do this only once each turn.",
    label: 'Replace a skill with 2 Engineer',
    window: 'facingDilemma',
    condition: firstCompletedMissionWas('s'),
    cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
    limit: ONCE_EACH_TURN,
    steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Engineer', level: 2 } }],
  }),
]);
