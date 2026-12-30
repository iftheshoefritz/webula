import { defineCard } from '../model';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';

export default defineCard('A British Tar', [
  // (#2644) "When you fail a mission attempt": the fail of 5.c (Glossary › attempting missions, p. 16), whose event
  // carries how many unstopped personnel the attempt began with (`began`, 1.b), so one who joined later does not count.
  // "No dilemmas beneath that mission" is read at the offer, after the overcome dilemmas went beneath it. "The opponent
  // on your left's dilemma pile" is the table's, the bot's (#2361); the cards go face up beneath the failed mission,
  // the event's (`beneathEventMission`). An interrupt of the hand, played to the discard pile by its use.
  triggered(
    { when: 'attempt.failed' },
    triggerRow(
      "When you fail a mission attempt that you began with nine or more personnel, if there are no dilemmas beneath that mission, place the top two cards of the opponent on your left's dilemma pile face up beneath that mission.",
      'hand',
      {
        kind: 'attemptFailed',
        where: (event, { view }) =>
          (event.began ?? 0) >= 9 && !(view.missions[event.missionIndex]?.underMission ?? []).some((c) => c.type === 'dilemma'),
      },
      [{ kind: 'place', of: { kind: 'dilemmaPileTop', count: 2 }, to: { kind: 'beneathEventMission' } }],
      { may: true },
    ),
  ),
]);
