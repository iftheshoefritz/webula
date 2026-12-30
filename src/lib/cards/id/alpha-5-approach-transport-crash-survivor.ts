import { changeDraw, changeSpend } from '../../effectSteps';
import { missionAbility, ATTEMPT_BEGINS } from '../missionAbilities';
import { defineCard } from '../model';

export default defineCard('Alpha 5 Approach Transport Crash Survivor', [
  // Only the player's own attempts: the table has no opponent's attempt. In a bot game the change is to the
  // bot's numbers; the bot always takes it.
  missionAbility(
    'Alpha 5 Approach',
    "When a player's personnel begin a mission attempt with five or less personnel, the player to the left of that player may draw six extra dilemmas and spend six extra on dilemmas.",
    ATTEMPT_BEGINS,
    {
      trigger: 'onAttemptStart',
      condition: { kind: 'attempting', query: { max: 5 } },
      change: { steps: [changeDraw(6), changeSpend(6)] },
      anywhere: true,
    },
  ),
]);
