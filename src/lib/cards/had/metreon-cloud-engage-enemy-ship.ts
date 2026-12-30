import { beginEngagement } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// Metreon Cloud Engage Enemy Ship (#3068): the order of the mission card, the verb begin an engagement, only of a
// staffed ship at this mission (`source: 'atMission'`), so it is offered only while one is there. "The winner scores
// 5 points": the player's win scores. The opponent's win, and the opponent's use of the order on their own turn ("Any
// player may execute this order"), are not on the solo table (#2242, #1758). Other Important Rules › Engagements, p. 14.
export default defineCard('Metreon Cloud Engage Enemy Ship', [
  ordered({
    text: 'Begin an engagement at this mission. The winner scores 5 points. Any player may execute this order during their turn.',
    cost: [],
    steps: [beginEngagement('ship', [{ types: ['ship'] }], [{ kind: 'score', points: 5 }], { source: 'atMission' })],
  }),
]);
