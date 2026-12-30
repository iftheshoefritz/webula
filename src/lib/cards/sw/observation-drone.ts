import { exchangeDiscardWithDeck, shuffle } from '../../effectSteps';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

// (#2282) A user of the cover at an [AQ] mission: up to three cards of the discard pile into the draw deck, as many of
// the draw deck to the discard pile, then the shuffle.
export default defineCard('Observation Drone', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete an [AQ] mission, you may exchange up to three cards in your discard pile with the same number of cards from your deck. Then shuffle your deck.',
      'table',
      { kind: 'missionCompleted', cover: 'user', mission: { quadrant: 'a' } },
      [exchangeDiscardWithDeck(3), shuffle()],
      { may: true },
    ),
  ),
]);
