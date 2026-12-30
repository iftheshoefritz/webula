import { defineCard } from '../model';
import { ordered } from '../effectAbilities';
import { PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('A Royal Welcome', [
  // An interrupt's order (#2698), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
  // includes playing interrupts"), and it waits in the resolving zone while the order runs. The cost destroys one of the
  // player's events of cost 3 or more. The skill is the opponent's to name; on the solo table the player names it for
  // them, and the log says so (`forOpponent`, as Call of the Nagus). It is kept on the interrupt (`named`) for the
  // download, which takes only a personnel with that skill (`namedSkill`) to a headquarters mission where that
  // personnel could be played; a download is a place, not a play (Glossary › play and place, p. 18), so no cost is
  // paid. The +1 is on the card the download placed, kept until `nextTurn` (`turnTimed`), "until the end of this turn".
  ordered({
    text: 'Destroy your event that has a cost of 3 or more to make your opponent name a skill (except Acquisition, Intelligence, Law, or Telepathy). You may download a personnel who has that skill and place him or her at your headquarters mission where that personnel could be played. That personnel is attributes +1 until the end of this turn.',
    cost: [
      {
        kind: 'destroy',
        of: { kind: 'commanded', test: [{ types: ['event'], costAtLeast: 3 }], text: 'your event that has a cost of 3 or more' },
      },
    ],
    steps: [
      {
        kind: 'chooseValue',
        of: { kind: 'skill', exclude: ['Acquisition', 'Intelligence', 'Law', 'Telepathy'], anySkill: true, forOpponent: true },
      },
      {
        kind: 'download',
        of: { kind: 'test', test: [{ types: ['personnel'] }], testText: 'a personnel who has that skill', namedSkill: true },
        upTo: 1,
        to: { kind: 'headquarters', whereCouldBePlayed: true },
        may: true,
      },
      {
        kind: 'modify',
        of: { kind: 'downloaded' },
        changes: PERSONNEL_PLUS(1),
        text: 'that personnel is attributes +1 until the end of this turn',
      },
    ],
  }),
]);
