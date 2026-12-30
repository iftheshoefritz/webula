import { defineCard } from '../model';
import { immuneToDilemmas } from '../modifierAbilities';

export default defineCard('Soval Vulcan Ambassador', [
  immuneToDilemmas(
    'While present with two [SF] personnel or two Vulcans, this personnel cannot be stopped or killed by dilemmas that cost 3 or more.',
    {
      stop: true,
      kill: true,
      when: {
        minCost: 3,
        present: [
          { anyOf: [{ affiliation: 'starfleet' }], count: 2 },
          { anyOf: [{ traits: ['vulcan'] }], count: 2 },
        ],
      },
    },
  ),
]);
