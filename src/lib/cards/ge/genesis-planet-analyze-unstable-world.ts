import { allConditions, thisMissionShowsFront, thisMissionComplete } from '../../tableView';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { discardAwayTeamHere, flipThisMission } from '../../effectSteps';

export default defineCard('Genesis Planet Analyze Unstable World', [
  // (#2857) The order of the mission card, on its front face only. "Lose 5 points to …" is the cost: "that action
  // cannot be taken" with no points (Glossary › lose points, p. 17). The table knows whether the mission is complete,
  // so the order is not offered before. "On this planet" is the away team here; the ships and their crews stay.
  ordered({
    text: "If this mission is complete, lose 5 points to place each personnel and equipment on this planet into their owner's discard pile. Then, flip this mission.",
    cost: [{ kind: 'score', points: -5 }],
    offeredWhile: allConditions(thisMissionShowsFront(), thisMissionComplete()),
    steps: [discardAwayTeamHere(), flipThisMission()],
  }),
]);
