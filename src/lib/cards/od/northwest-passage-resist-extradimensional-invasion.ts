import { missionAbility, ATTEMPT_BEGINS } from '../missionAbilities';
import { defineCard } from '../model';

// "When ten or more of your [Bor] personnel attempt this mission" (attempting missions, 1.b): the unstopped attempting
// personnel of the Borg affiliation, counted as the attempt begins. "You may draw": an offer of the attempt popup. The
// dilemmas of the core are counted then too, and with none the draw is not offered.
export default defineCard('Northwest Passage Resist Extradimensional Invasion', [
  missionAbility(
    'Northwest Passage',
    'When ten or more of your [Bor] personnel attempt this mission, you may draw a card for each dilemma in your core (limit 3).',
    ATTEMPT_BEGINS,
    {
      trigger: 'onAttemptStart',
      condition: { kind: 'attempting', query: { min: 10, affiliation: 'borg' } },
      change: {
        steps: [{ kind: 'draw', count: { kind: 'perSourceCard', source: { kind: 'core' }, test: [{ types: ['dilemma'] }], limit: 3 } }],
        offer: { key: 'northwest-passage', label: 'Draw a card for each dilemma in your core' },
      },
    },
  ),
]);
