import { when, mustCommandPersonnel } from '../../modifiers/builders';
import { unstop, cannotAttemptEventMissionThisTurn } from '../../effectSteps';
import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

// (#2671) "When your mission attempt ends": its fail (5.c) or its completion (5.a, Glossary › attempting missions,
// p. 16), one row each, as Data Laughing's. An interrupt of the hand, played into the resolving zone by its use, while
// the play's requirement holds; the lost points are the use's cost. "Who became stopped during that mission attempt":
// the personnel stopped at the end and not as the attempt began, which the end's event carries (`stoppedDuring`), the
// ones the fail stopped too, since 5.c stops them before the fail's triggers process; each is unstopped wherever it is
// now. An end with none recorded (an entry from before, or a completion outside an attempt) gives no offer. "You cannot
// attempt that same mission again this turn": a ban on the event's mission until the end of the turn, which warns on
// a second attempt there (`attemptWarningsOf`).
export default defineCard('Indomitable', [
  mustCommand('interrupt', 3, '[Bor]'),
  ...(['attempt.failed', 'mission.completed'] as const).map((when) =>
    triggered(
      { when },
      triggerRow(
        'When your mission attempt ends, lose 5 points to unstop each of your personnel who became stopped during that mission attempt. You cannot attempt that same mission again this turn.',
        'hand',
        { kind: when === 'attempt.failed' ? 'attemptFailed' : 'missionCompleted', where: (event) => event.stoppedDuring !== undefined },
        [
          unstop(0, 'each of your personnel who became stopped during that mission attempt', [{ types: ['personnel'] }], {
            at: 'eventStoppedDuringAttempt',
            each: true,
          }),
          cannotAttemptEventMissionThisTurn(),
        ],
        { may: true, useCost: [{ kind: 'score', points: -5 }], condition: mustCommandPersonnel(3, '[Bor]') },
      ),
    ),
  ),
]);
