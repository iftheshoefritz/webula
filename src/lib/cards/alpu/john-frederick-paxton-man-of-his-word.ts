import { defineCard } from '../model';
import { commandsNone } from '../../tableView';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('John Frederick Paxton Man of His Word', [
  // (#3023, 12b-1-1 of #2979) A "While … facing a dilemma" action of his own, the verb replace on one skill of the faced
  // dilemma's requirements (`facedDilemma.requiresSkill`), as Perilous Proposal's. "If you do not command a [SF] Officer
  // personnel" counts only an unstopped one: "When your card is stopped, you do not "lose command" of that card.
  // However, you cannot use stopped cards to satisfy a command requirement." (Glossary › stopped, pp. 19-20) The cost
  // kills a [SF] Dissident of his away team or crew (`present`); the text has no "another", so he may kill himself, and
  // the replace still happens: the cost is paid first.
  usedInAttempt({
    text: 'While this personnel is facing a dilemma that requires a skill, if you do not command a [SF] Officer personnel, you may kill your [SF] Dissident personnel present to replace all levels of that skill with 2 Geology.',
    label: 'Replace a skill with 2 Geology',
    window: 'facingDilemma',
    facedDilemma: { requiresSkill: true },
    condition: commandsNone(
      { of: 'personnel', unstopped: true, affiliation: 'starfleet', skill: 'officer' },
      { text: 'you do not command a [SF] Officer personnel' },
    ),
    cost: [
      {
        kind: 'kill',
        of: {
          kind: 'yourPersonnel',
          test: [{ types: ['personnel'], affiliations: ['starfleet'], keywords: ['dissident'] }],
          present: true,
          text: 'your [SF] Dissident personnel present',
        },
      },
    ],
    steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Geology', level: 2 } }],
  }),
]);
