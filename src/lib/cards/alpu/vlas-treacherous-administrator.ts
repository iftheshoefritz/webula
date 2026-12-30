import { defineCard } from '../model';
import { immuneToDilemmas } from '../modifierAbilities';

export default defineCard("V'Las Treacherous Administrator", [
  immuneToDilemmas(
    'While present with two [Rom] personnel or two Vulcans, this personnel cannot be stopped or killed by dilemmas that cost 3 or less.',
    {
      stop: true,
      kill: true,
      when: {
        maxCost: 3,
        present: [
          { anyOf: [{ affiliation: 'romulan' }], count: 2 },
          { anyOf: [{ traits: ['vulcan'] }], count: 2 },
        ],
      },
    },
  ),
]);
