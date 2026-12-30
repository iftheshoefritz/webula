import { hasAffiliation } from '../../modifiers/words';
import { defineCard } from '../model';
import { unstoppedPersonnel, presentWithSource } from '../../triggers/titles/aboutTo';
import { triggerRow } from '../../triggers/model';
import { ONCE_EACH_TURN } from '../../useLimit';
import { triggered } from '../actionAbilities';

export default defineCard('Lursa Romulan Conspirator', [
  // An optional response of the table to a dilemma's pending stop (#2865, batch 4c-2 of #2763), not a prevent: the stop
  // then happens. The use names one other [Rom] personnel of the action present with her (`presentWithSource`), whose
  // skill she gains, the player's pick, for the rest of the attempt (`gainsSkillOf` `eventSubject`). She may be about to be
  // stopped by the same action herself.
  triggered(
    { when: 'dilemma.action' },
    triggerRow(
      'When you other [Rom] personnel present is about to be stopped by a dilemma, this personnel may gain one of his or her skills until the end of that mission attempt. You may do this only once each turn.',
      'table',
      {
        kind: 'aboutTo',
        byDilemma: true,
        where: (event, { view, source }) =>
          event.op === 'stop' &&
          event.cards.some((c) => {
            const p = c.id === source?.id ? null : unstoppedPersonnel(view, c.id);
            return !!p && hasAffiliation(p, 'romulan') && presentWithSource(view, source, p.id);
          }),
      },
      [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillOf: { kind: 'eventSubject' },
          until: 'attempt',
          text: "gain one of that personnel's skills until the end of this mission attempt",
        },
      ],
      { may: true, limit: ONCE_EACH_TURN },
    ),
  ),
]);
