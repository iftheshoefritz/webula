import { triggered, PERSONNEL_PLUS } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';
import { killedCommanderOfAttemptingShip } from '../../triggers/events/personnelRemoved';
import { attemptingPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Richard Castillo Assuming Command', [
  // (#2799, 9d of #2768) A response to a kill by a dilemma (`killed`, `byDilemma`) of a personnel whose Commander keyword
  // names the ship the attempting crew is aboard: "Commander … establishing a corresponding relationship between the
  // personnel and ship" (Glossary › Commander, p. 16), so "your corresponding Commander … aboard his or her ship" is that
  // personnel aboard the ship it names (`killedCommanderOfAttemptingShip`). "Present" puts Castillo in the same crew, an
  // unstopped attempting personnel, as a stopped card cannot use its game text (Glossary › stopped, p. 20). The change
  // and the two skills of the player's choice last until the end of the attempt; "New skills that are gained are not
  // "listed skills"" (Play and Draw Cards › Skills, p. 9).
  triggered(
    { when: 'killed' },
    triggerRow(
      'When your corresponding Commander present aboard his or her ship is killed by a dilemma, you may make this personnel attributes +5 and gain two skills of your choice until the end of that mission attempt.',
      'table',
      {
        kind: 'killed',
        byDilemma: true,
        where: (event, context) =>
          attemptingPersonnel(context.view, context.view.attempt).some((p) => p.id === context.source?.id) &&
          killedCommanderOfAttemptingShip(event, context),
      },
      [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: PERSONNEL_PLUS(5),
          until: 'attempt',
          text: 'make this personnel attributes +5',
        },
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillOf: { kind: 'anySkill' },
          until: 'attempt',
          text: 'gain a skill of your choice until the end of that mission attempt',
        },
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillOf: { kind: 'anySkill' },
          until: 'attempt',
          text: 'gain a second skill of your choice until the end of that mission attempt',
        },
      ],
      { may: true },
    ),
  ),
]);
