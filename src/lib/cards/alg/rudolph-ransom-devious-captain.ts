import { defineCard } from '../model';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Rudolph Ransom Devious Captain', [
  // (#3018) A "While … attempting a mission" self row, offered for the whole attempt while two stopped [Voy] Treachery
  // personnel are present and there is a point to lose. All that comes before "to" is the cost (Glossary › actions, p.
  // 15), the choice of the two too. Unstopped, they are of the attempting away team or crew, so they join the attempt,
  // and they face the dilemma already revealed. The text names stopped personnel, so it may affect them (Glossary ›
  // stopped, p. 20).
  usedInAttempt({
    text: 'While this personnel is attempting a mission, you may lose 5 points and choose two of your stopped [Voy] Treachery personnel present and stop this personnel to unstop those two personnel. Those personnel join this mission attempt.',
    label: 'Unstop two personnel',
    cost: [
      { kind: 'score', points: -5 },
      {
        kind: 'choose',
        of: {
          kind: 'present',
          stopped: true,
          count: 2,
          test: [{ types: ['personnel'], icons: ['[voy]'], skills: ['treachery'] }],
          text: 'two of your stopped [Voy] Treachery personnel present',
        },
      },
      { kind: 'stop', of: { kind: 'thisCard' } },
    ],
    steps: [{ kind: 'unstop', of: 'costCards' }],
  }),
]);
