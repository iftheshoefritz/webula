import { cardTitleOf } from '../../../cardTitle';
import { unless } from '../families';
import { CORE_EVENTS, D, dilemmaList } from '../define';
import { PlayState } from '../play';

// The dilemmas that take command of the player's personnel, as Space Seed does (#2459). The bot commands none of the
// player's personnel before a take, so "does not command that personnel" always holds. Each takes the personnel at
// once in place of a stop: `remove` skips a personnel already stopped, so a stop then a take would record only the stop.
// Compromised Tactics reads the personnel the bot took command of (#2460).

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

/** The unstopped attempting copies of `title`: the personnel of that card title ("copy", Play and Draw Cards, p. 8). */
const copiesOf = (s: PlayState, title: string) => s.unstopped().filter((k) => cardTitleOf(s.name(k)) === title);

/** The skills printed on a personnel as a requirement: each at its printed level, with no attribute test. */
const skillsBranch = (skills: number[]) => [{ skills, attrs: [-1, -1, -1] as [number, number, number] }];

// "Your opponent chooses a personnel they command but do not own. Your copies of that personnel are stopped. Unless you
// have the skills on that personnel, all your personnel are stopped." A copy is a card of the same title, as in "if you
// currently command another copy of that card" (Play and Draw Cards, p. 8). The check comes after the stop, so a copy
// lends no skill to it. With no personnel the bot commands, nothing is chosen and no skill is required: "you must perform
// as much as you can and ignore the rest" (Glossary › actions › Effects, p. 15).
// The bot chooses the worst for the player: a personnel whose skills the group lacks once its copies are stopped, then
// the most copies, then the first in zone order. `botChoiceIsRandom` (#2435) does not reach it: the choice is of the
// bot's own commanded personnel, not of the player's.
dilemma(
  'Compromised Tactics',
  D,
  3,
  'bot-chooses',
  (s) => {
    const candidates = s.botCommanded();
    if (!candidates.length) {
      s.trace?.('  the bot commands no personnel: no effect');
      return;
    }
    let best = 0;
    let bestRank = [-1, -1];
    candidates.forEach((c, i) => {
      const f = s.fork();
      const copies = copiesOf(f, c.title);
      f.stop(copies);
      const rank = [f.has(skillsBranch(c.skills)) ? 0 : 1, copies.length];
      if (rank[0] > bestRank[0] || (rank[0] === bestRank[0] && rank[1] > bestRank[1])) [best, bestRank] = [i, rank];
    });
    const chosen = candidates[best];
    s.label(`Chose ${chosen.title}`);
    s.stop(copiesOf(s, chosen.title));
    if (!s.has(skillsBranch(chosen.skills))) s.stopAll();
  },
  { gap: 'no effect while the bot commands no personnel' },
);

export const TAKE_COMMAND_MODELS = models;
