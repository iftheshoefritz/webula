import { unless } from '../families';
import { CORE_EVENTS, D, dilemmaList } from '../define';

// The dilemmas that take command of the player's personnel, as Space Seed does (#2459). The bot commands none of the
// player's personnel before a take, so "does not command that personnel" always holds. Each takes the personnel at
// once in place of a stop: `remove` skips a personnel already stopped, so a stop then a take would record only the stop.

const { models, dilemma } = dilemmaList();

/** "You still have nine personnel remaining": the unstopped personnel left once the first selected leaves. */
const BIO_NEURAL_REMAINING = 9;

// "Randomly select a personnel to be stopped. If your opponent does not command that personnel and you still have nine
// personnel remaining, place him or her on your opponent's headquarters mission instead, then randomly select a second
// personnel that your opponent does not command to be placed on that opponent's headquarters mission. That opponent now
// commands those personnel." The second personnel is selected from the attempting group; one take of both gives one
// `commandLost`.
dilemma('Bio-neural Computer Core', D, 4, 'own', (s) => {
  const [first] = s.select(1);
  if (first === undefined) return;
  const rest = s.unstopped().filter((k) => k !== first);
  if (rest.length < BIO_NEURAL_REMAINING) {
    s.stop([first]);
    return;
  }
  s.label('Nine personnel remaining');
  s.takeCommand([first, ...s.select(1, rest)]);
});

// "Unless you have Diplomacy, Leadership, and Physics or Exobiology, Medical, and Cunning>28, randomly select a
// personnel to be stopped, and if the opponent on your left commands [Unicomplex] and does not command that personnel,
// he or she may place that personnel there. Your opponent now commands that personnel."
dilemma(
  'Dangerous Standoff',
  D,
  2,
  'unless',
  unless('Diplomacy, Leadership, and Physics or Exobiology, Medical, and Cunning>28', (s) => {
    s.label('Commands Unicomplex');
    s.takeCommand(s.select(1));
  }),
  { category: '3', assumption: 'the bot commands Unicomplex, so it places the personnel there' },
);

// "Unless you have Diplomacy, 2 Leadership and Integrity>28 or Biology, 2 Exobiology and Cunning>34, randomly select a
// personnel to be stopped. If your opponent has more events in their core than you and does not command that personnel,
// place that personnel at their [HQ] mission. (They now command that personnel.)" Off the table `coreEvents` is absent,
// so the search scores the take.
dilemma(
  'Not Quite Domesticated Pets',
  D,
  3,
  'unless',
  unless('Diplomacy, 2 Leadership and Integrity>28 or Biology, 2 Exobiology and Cunning>34', (s) => {
    const picked = s.select(1);
    if ((s.attempt.table.coreEvents ?? 0) >= CORE_EVENTS) {
      s.stop(picked);
      return;
    }
    s.label('Bot has more events in its core');
    s.takeCommand(picked);
  }),
  { category: '1', assumption: `the bot's core holds ${CORE_EVENTS} events, so it takes the personnel while yours holds fewer` },
);

export const TAKE_COMMAND_MODELS = models;
