import { drawPerMission } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';
import { defineCard } from '../model';

export default defineCard('Heler', [
  // "When you play this personnel, you may draw a card for each mission you command that requires Strength." (#2785)
  whenPlayed('When you play this personnel, you may draw a card for each mission you command that requires Strength.', {
    steps: [{ ...drawPerMission({ requires: 'strength' }), may: true }],
    text: 'You may draw a card for each mission you command that requires Strength.',
  }),
]);
