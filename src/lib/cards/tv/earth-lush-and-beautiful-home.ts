import { draw } from '../../effectSteps';
import { ONCE_EACH_TURN } from '../../useLimit';
import { missionAbility } from '../missionAbilities';
import { defineCard } from '../model';
import { printedHeadquartersRule } from '../placeAbilities';

export default defineCard('Earth Lush and Beautiful Home', [
  printedHeadquartersRule('You may play [TOS] cards, [NA] cards, and equipment at this mission.'),
  // Offered after a play of a [TOS] card into Earth's away team or onto Earth's mission card, never into a crew at
  // Earth.
  missionAbility(
    'Earth',
    'When you play a [TOS] card here, you may spend a counter to draw two cards. You may do this only once each turn.',
    { when: 'play.played' },
    {
      trigger: 'spend',
      spend: { counters: 1, condition: { kind: 'playedHereThisTurn', play: { icon: '[tos]' } }, limit: ONCE_EACH_TURN, steps: [draw(2)] },
    },
  ),
]);
