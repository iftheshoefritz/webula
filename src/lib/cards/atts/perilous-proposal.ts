import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Perilous Proposal', [
  // An interrupt of the hand (#2599), a "While" one, with no cost: the verb replace on the faced dilemma's
  // requirements, as Ascertain's, at a mission of printed span 4 or more (`minSpan`).
  usedInAttempt({
    text: "While your [Fed] personnel is facing a dilemma at a mission with span 4 or more, replace all levels of any one skill in that dilemma's requirements with 2 Astrometrics.",
    label: 'Replace a skill with 2 Astrometrics',
    window: 'facingDilemma',
    source: 'hand',
    mission: { minSpan: 4 },
    who: [{ types: ['personnel'], affiliations: ['federation'] }],
    steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Astrometrics', level: 2 } }],
  }),
]);
