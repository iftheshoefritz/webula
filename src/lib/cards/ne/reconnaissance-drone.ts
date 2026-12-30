import { shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Reconnaissance Drone', [
  // "When you play this personnel, you may download a non-Drone personnel, then place that personnel on top of your deck."
  whenPlayed('When you play this personnel, you may download a non-Drone personnel, then place that personnel on top of your deck.', {
    steps: [
      {
        kind: 'download',
        of: { kind: 'test', test: [{ types: ['personnel'], notKeywords: ['drone'] }], testText: 'a non-Drone personnel' },
        upTo: 1,
        to: { kind: 'drawDeckTop' },
        may: true,
      },
      shuffle(),
    ],
    text: 'You may download a non-Drone personnel, then place that personnel on top of your deck.',
  }),
]);
