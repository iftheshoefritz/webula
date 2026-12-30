import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

const RULE_OF_ACQUISITION_33 =
  'When your [Fer] personnel is facing a dilemma, say "It never hurts to suck up to the boss" to choose one - make that personnel attributes +2 until the end of the turn; or replace all levels of any one skill in that dilemma\'s requirements with 3 Acquisition.';

export default defineCard('Rule of Acquisition #33', [
  // An interrupt of the hand (#2400) with no cost: "say …" costs nothing. "Choose one" is a choice between two verbs,
  // modify and replace, so it is two rows of the same clause: the use of either plays the interrupt to the discard
  // pile, and the other goes with it. The first makes the chosen [Fer] personnel attributes +2 until the end of the
  // turn (the table's `turnTimed`); the second is the verb replace on the faced dilemma's requirements, as Ascertain's.
  usedInAttempt({
    text: RULE_OF_ACQUISITION_33,
    label: 'Attributes +2',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['ferengi'] }],
    steps: [{ kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2), until: 'turn' }],
  }),
  usedInAttempt({
    text: RULE_OF_ACQUISITION_33,
    label: 'Replace a skill with 3 Acquisition',
    window: 'facingDilemma',
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['ferengi'] }],
    steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Acquisition', level: 3 } }],
  }),
]);
