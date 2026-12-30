import { removeTopDilemmasFromGame } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { ONCE_EACH_ATTEMPT } from '../../useLimit';
import { defineCard } from '../model';

// (#2284) A user of the completion's cover (`cover: 'user'`); mandatory. "Each player": the top two of the player's own
// dilemma pile; the bot's pile is left, as no bot step removes from it. "Only once each mission attempt" needs no
// limit: an attempt completes its mission at most once.
export default defineCard('Rayva Bureaucratic Ally', [
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill to complete a mission, each player removes the top two cards of his or her dilemma pile from the game. You may do this only once each mission attempt.',
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [removeTopDilemmasFromGame(2)],
      // Its clause's limit (#2563), read by `clauseUseLimit`: a mission completes once in an attempt, so it limits
      // nothing more.
      { limit: ONCE_EACH_ATTEMPT },
    ),
  ),
]);
