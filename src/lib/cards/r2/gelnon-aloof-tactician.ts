import { defineCard } from '../model';
import { shuffle } from '../../effectSteps';
import { nonHeadquartersInAlpha } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Gelnon Aloof Tactician', [
  // "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, you may download a
  // Jem'Hadar and place it aboard your [Dom] ship."
  whenPlayed(
    "When you play this personnel, if each of your non-headquarters missions is an [AQ] mission, you may download a Jem'Hadar and place it aboard your [Dom] ship.",
    {
      steps: [
        {
          kind: 'download',
          of: { kind: 'test', test: [{ species: ["jem'hadar"] }], testText: "a Jem'Hadar" },
          upTo: 1,
          to: { kind: 'aboardShip', affiliation: 'dominion', text: 'your [Dom] ship' },
          may: true,
        },
        shuffle(),
      ],
      condition: nonHeadquartersInAlpha,
      text: "You may download a Jem'Hadar and place it aboard your [Dom] ship.",
    },
  ),
]);
