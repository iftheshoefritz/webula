import { BOT_SKILLS } from '../../requirements';
import { Play, req, whoHas } from '../families';
import { Attr, ATTR_NAMES } from '../play';
import { D, dilemmaList, modelOf, names } from '../define';

// The Chula pile (#1507): the 7 Chula titles the two pilot piles lack. Each draws its randoms and traces
// its lines as the Chula bot of #1282 did, so the hand-worked cases of #1282 and the partner cases of
// #1357 hold on the pile play.

const { models, dilemma } = dilemmaList();

// Each draws its randoms and traces its lines as the Chula bot of #1282 did, so the hand-worked cases
// of #1282 and the partner cases of #1357 hold on the pile play.

/** Chula: Echoes and Chula: Move Along Home: three random personnel, all stopped when the highest `attr` is even. */
const highestEven =
  (attr: Attr): Play =>
  (s) => {
    const ks = s.select(3);
    const highest = Math.max(...ks.map((k) => s.attr(k, attr)));
    const label = `selects ${names(s, ks)}, highest ${ATTR_NAMES[attr]} ${highest}`;
    if (highest % 2 === 0) s.stop(ks, label);
    else s.trace?.(`  ${label}: odd, no effect`);
  };

dilemma('Chula: Echoes', D, 1, 'random-select', highestEven(1));
dilemma('Chula: Move Along Home', D, 3, 'random-select', highestEven(2));

dilemma('Chula: Unfortunate Roll', D, 1, 'random-select', (s) => {
  const ks = s.select(3);
  const total = ks.reduce((t, k) => t + s.attr(k, 0), 0);
  const label = `selects ${names(s, ks)}, total Integrity ${total}`;
  if (total % 2 === 1) s.stop(ks, label);
  else s.trace?.(`  ${label}: even, no effect`);
});

// "Randomly select three personnel. Unless those personnel have **2 Officer** or **twelve different skills**, all three
// are stopped." 2 Officer is read on the three together as a requirement (#2415: `hasAmong`), first, so that a change of
// requirements reaches it; the parser reads no count of skills, so the twelve stay a plain count.
const twoOfficer = req('2 Officer');
dilemma('Chula: Trickery', D, 2, 'random-select', (s) => {
  const ks = s.select(3);
  const officer = s.hasAmong(twoOfficer, ks);
  const different = BOT_SKILLS.filter((_, i) => ks.some((k) => s.skill(k, i) > 0)).length;
  const label = `selects ${names(s, ks)}, ${officer ? '' : 'no '}2 Officer, ${different} different skills`;
  if (officer || different >= 12) s.trace?.(`  ${label}: no effect`);
  else s.stop(ks, label);
});

// "Unless **one half has a personnel with Leadership, a second personnel with Cunning>5, and a third personnel with
// Honor**, randomly select one half to be stopped." Each role is one personnel: Leadership and Honor are read on that
// personnel as requirements (#2416: `whoHas`), and Cunning>5 stays a plain test, since a change of requirements replaces
// only skills.
const leadership = whoHas('Leadership');
const honor = whoHas('Honor');
dilemma('Chula: The Precipice', D, 2, 'own', (s) => {
  if (s.live % 2 === 1) {
    s.trace?.(`  ${s.live} personnel, an odd number: no effect`);
    return;
  }
  const order = s.select(s.live, undefined, { order: true });
  const halves = [order.slice(0, s.live / 2), order.slice(s.live / 2)];
  const met = (half: number[]) =>
    half.some(
      (a) => leadership(s, a) && half.some((b) => b !== a && s.attr(b, 1) > 5 && half.some((c) => c !== a && c !== b && honor(s, c))),
    );
  if (halves.some(met)) s.trace?.('  one half has Leadership, Cunning>5 and Honor: no effect');
  else s.stop(halves[s.roll() < 0.5 ? 0 : 1], 'no half has Leadership, Cunning>5 and Honor');
});

dilemma('Chula: Pick One to Save Two', D, 2, 'choose', (s) => {
  const ks = s.select(3);
  // The best choice, without sight of the rest of the stack: return the first personnel whose loss keeps
  // the mission requirements met; when none does, stop all three, which is no lasting damage.
  s.playerChoice();
  const option = s.attempt.choice === 'random' ? Math.floor(s.rand() * (ks.length + 1)) - 1 : ks.findIndex((k) => s.meetsWithout([k]));
  if (option < 0) {
    s.stop(ks, `selects ${names(s, ks)}; the player stops all`);
  } else {
    s.returnToHand([ks[option]], undefined, true);
    s.trace?.(`  selects ${names(s, ks)}; the player returns ${s.name(ks[option])} to the hand`);
  }
});

const GAME = 'Chula: The Game';

// goesUnder: false, never beneath this mission: it is placed on the mission, and goes beneath it only when a later attempt completes it.
dilemma(
  GAME,
  D,
  0,
  'changes-later',
  (s) => {
    s.trace?.(`  goes onto the mission (${s.placedCopies(modelOf(GAME)!)} there now)`);
  },
  {
    goesUnder: false,
    placement: 'placedOn',
    leads: true,
    placed: {
      // Before a dilemma whose title begins with "Chula", each copy on the mission stops one random unstopped
      // personnel. The select is not the dilemma's own, so a kept roll never decides it.
      'dilemma.aboutToFace': (s, faced, copies) => {
        if (!faced.title.startsWith('Chula')) return;
        for (let c = 0; c < copies && s.live > 0; c++) {
          const [k] = s.select(1, undefined, { why: GAME });
          s.stop([k], GAME, true);
          s.trace?.(`  ${GAME} on the mission stops ${s.name(k)}`);
        }
      },
    },
  },
);

export const CHULA_MODELS = models;
