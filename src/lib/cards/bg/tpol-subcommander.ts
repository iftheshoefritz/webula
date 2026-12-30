import { defineCard } from '../model';
import { selfGain } from '../modifierAbilities';

export default defineCard("T'Pol Subcommander", [
  selfGain('While this personnel is present with a Human, she gains Diplomacy and Exobiology.', {
    span: 'attemptingMission',
    skills: ['Diplomacy', 'Exobiology'],
    partner: { anyOf: [{ traits: ['human'] }], count: 1 },
  }),
]);
