import { draw } from '../../effectSteps';
import { defineCard } from '../model';
import { mustPlayToBakuPlanet } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { removedUnlessOnBakuPlanet } from './shared';

export default defineCard('Anij Guiding Light', [
  mustPlayToBakuPlanet(),
  removedUnlessOnBakuPlanet('her'),
  // "Order - Stop one of your personnel present to draw a card." (#1960) Present: in her away team or crew, she too.
  ordered({
    text: 'Stop one of your personnel present to draw a card.',
    cost: [
      {
        kind: 'stop',
        of: { kind: 'yourPersonnel', test: [{ types: ['personnel'] }], text: 'one of your personnel present', present: true },
      },
    ],
    steps: [draw(1)],
  }),
]);
