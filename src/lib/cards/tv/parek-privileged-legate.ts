import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Parek Privileged Legate', [
  // (#2956, 8a-1 of #2767) "When this personnel gains a skill" (Play and Draw Cards › Skills, p. 9): a `skillGained`
  // event of his, from an attempt ability's gain or a trigger's, an order's or a play's (`skillGainedEventsOf`). The
  // skill is the player's pick of any, until the end of the turn (`turnTimed`). His own gain gives a `skillGained`
  // too, which the once-each-turn limit refuses.
  triggered(
    { when: 'skill.gained' },
    triggerRow(
      'When this personnel gains a skill, he may gain any one skill of your choice until the end of this turn. You may do this only once each turn.',
      'table',
      { kind: 'skillGained', self: true },
      [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillOf: { kind: 'anySkill' },
          text: 'gain any one skill of your choice until the end of this turn',
        },
      ],
      { may: true, limit: ONCE_EACH_TURN },
    ),
  ),
]);
