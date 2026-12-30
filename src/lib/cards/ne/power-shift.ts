import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Power Shift', [
  mustCommand('event', 3, '[Rom]'),
  // (#2565) An event of the core, a "While … is attempting a mission" one: "(When/While) . . . is attempting a mission"
  // triggers process and may be used at any time until the end of step 4.a (3.h), and until the end of the mission
  // attempt (5.a) (Glossary › attempting missions, p. 16). The cost loses 5 points (`score -5`, refused with no
  // point to lose: Play and Draw Cards › Paying Costs, p. 8). "Each of your [Rom] personnel" are those of the attempting group with the [Rom] affiliation (`involved`),
  // as Standard Punishment's are: no other personnel of the player's takes part in the attempt.
  usedInAttempt({
    text: 'While your [Rom] personnel is attempting a mission, you may lose 5 points to make each of your [Rom] personnel attributes +1 until the end of this mission attempt.',
    label: 'Each [Rom] attributes +1',
    window: 'attempting',
    source: 'core',
    who: [{ types: ['personnel'], affiliations: ['romulan'] }],
    cost: [{ kind: 'score', points: -5 }],
    steps: [{ kind: 'modify', target: 'involved', changes: PERSONNEL_PLUS(1) }],
  }),
]);
