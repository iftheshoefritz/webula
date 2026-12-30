import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { ritualDraw } from '../effectAbilities';
import { shuffleDilemmaPile } from '../../effectSteps';

export default defineCard('Alvera Tree Ritual', [
  ritualDraw(),
  // (#2560) "When a personnel begins a mission attempt, you may have each player shuffle his or her dilemma pile."
  // Step 1.b of the attempt (Glossary › attempting missions, p. 16: "your personnel begin a mission attempt"),
  // `attemptStarted`. The table holds one dilemma pile, so one shuffle covers "each player": in a bot game it is the
  // bot's pile, and the player has none on the table; in a solo game it is the only pile. The bot never attempts a
  // mission, so the attempt is the player's.
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When a personnel begins a mission attempt, you may have each player shuffle his or her dilemma pile.',
      'core',
      { kind: 'attemptStarted' },
      [shuffleDilemmaPile()],
      { may: true },
    ),
  ),
]);
