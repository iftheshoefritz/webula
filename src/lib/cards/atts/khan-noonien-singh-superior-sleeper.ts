import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';
import { missions } from '../../tableView';
import { downloadEach, shuffle } from '../../effectSteps';

export default defineCard('Khan Noonien Singh Superior Sleeper', [
  // (#2873) "If each of your missions is a planet mission": a headquarters mission is no planet mission, so it fails the
  // condition. A download goes to the hand (Play and Draw Cards › Important Game Terms, p. 9); "then place one of those
  // cards in your discard pile": the first card the player picks goes to the discard pile and the second stays in the
  // hand (`each`, #2320), so a download of one card discards it, as Kreetassa's routes do.
  whenPlayed(
    'When you play this personnel, if each of your missions is a planet mission, you may download two cards, then place one of those cards in your discard pile.',
    {
      steps: [
        downloadEach(
          2,
          'two cards',
          [{}],
          [{ to: { kind: 'discardPile' } }, { to: { kind: 'hand' } }],
          'then place the first you pick in your discard pile',
        ),
        shuffle(),
      ],
      condition: {
        kind: 'table',
        holds: (r) => missions(r).every((m) => m.type === 'p'),
        text: () => 'each of your missions is a planet mission',
      },
      text: 'You may download two cards, then place one of those cards in your discard pile.',
    },
  ),
]);
