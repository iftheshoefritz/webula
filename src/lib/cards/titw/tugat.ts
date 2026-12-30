import { ownTimedChangeTotal } from '../../tableView';
import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { attemptingPersonnel } from '../../triggers/titles/aboutTo';
import { triggered, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Tugat', [
  // (#2799, 9d of #2768) "While this personnel is attempting a mission" is the whole attempt (Glossary › attempting
  // missions, p. 16), the span of the row: it hears a discard from the hand (`cards.discarded`) of a ship, read in the
  // discard pile, while he is among the unstopped attempting personnel, as a stopped card cannot use its game text
  // (Glossary › stopped, p. 20). "Reveal him" shows a card already face up in play, so it costs nothing. "(limit +4)"
  // bounds the total, not the uses: each use is +1 until the end of the turn, so the row is offered while his own
  // changes of the turn and the attempt total less than +4 (`ownTimedChangeTotal`).
  triggered(
    { while: 'selfAttempting', during: 'attemptingMission' },
    triggerRow(
      'While this personnel is attempting a mission, if you discard a ship from hand, you may reveal him to make him attributes +1 until the end of the turn (limit +4).',
      'table',
      {
        kind: 'discarded',
        where: (event, { view, source }) =>
          event.from === 'hand' &&
          attemptingPersonnel(view, view.attempt).some((p) => p.id === source?.id) &&
          ownTimedChangeTotal(view, source?.id, 'strength') < 4 &&
          (event.cards ?? []).some((c) => view.discard.find((d) => d.id === c.id)?.type === 'ship'),
      },
      [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: PERSONNEL_PLUS(1),
          text: 'make him attributes +1 until the end of the turn',
        },
      ],
      { may: true },
    ),
  ),
]);
