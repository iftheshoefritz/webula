import { unstop } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Savar Alien Pawn', [
  // (#2197) After the stop of 5.c (Glossary › attempting missions, p. 16). "Each dilemma beneath a mission is an
  // overcome dilemma." (Glossary › dilemmas, p. 17), the dilemmas the fail put beneath too. "Present": the away team
  // or the crew he stood in (Other Important Rules › Present, p. 13), read before his kill.
  triggered(
    { when: 'attempt.failed' },
    triggerRow(
      'When you fail a mission attempt involving this personnel, if there are one or less dilemmas overcome at this mission, you may kill him to unstop each of your stopped Bluegill personnel present.',
      'self',
      {
        kind: 'attemptFailed',
        self: true,
        where: (event, { view }) => (view.missions[event.missionIndex]?.underMission ?? []).filter((c) => c.type === 'dilemma').length <= 1,
      },
      [
        unstop(0, 'stopped Bluegill personnel present', [{ types: ['personnel'], keywords: ['bluegill'] }], {
          present: true,
          each: true,
        }),
      ],
      { may: true, useCost: [{ kind: 'kill', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
