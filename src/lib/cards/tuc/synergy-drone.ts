import { defineCard } from '../model';
import { triggered, PERSONNEL_PLUS } from '../actionAbilities';
import { ownTimedChangeTotal } from '../../tableView';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { triggerRow } from '../../triggers/model';

export default defineCard('Synergy Drone', [
  // (#2974, 10c-1 of #2844) A mandatory response to a skill he gains (`skillGained`, Play and Draw Cards › Skills,
  // p. 9) that he did not have before the gain (the event's `alreadyHad`). "(limit +4)" bounds the total, not the uses,
  // as Tugat's (`titw/tugat.ts`): each is +1 until the end of the turn, so the row stands while his own changes of the turn and
  // the attempt total less than +4 (`ownTimedChangeTotal`). Not while he is stopped: he cannot use his game text then
  // (Glossary › stopped, p. 20).
  triggered(
    { when: 'skill.gained' },
    triggerRow(
      'When this personnel gains a skill he does not already have, he is attributes +1 until the end of the turn (limit +4).',
      'table',
      {
        kind: 'skillGained',
        self: true,
        where: (event, { view, source }) =>
          !event.alreadyHad && !!unstoppedPersonnel(view, source?.id) && ownTimedChangeTotal(view, source?.id, 'strength') < 4,
      },
      [{ kind: 'modify', of: { kind: 'thisCard' }, changes: PERSONNEL_PLUS(1), text: 'he is attributes +1 until the end of the turn' }],
    ),
  ),
]);
