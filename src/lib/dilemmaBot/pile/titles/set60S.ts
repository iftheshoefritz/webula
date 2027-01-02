import {
  both,
  botChooses,
  keywordIs,
  playerStops,
  req,
  selectRandom,
  sk,
  stopAll,
  stopRandom,
  unless,
  unlessGroup,
  unlessSelected,
} from '../families';
import { PileAttempt } from '../model';
import { Attr, ATTR_NAMES, PlayState } from '../play';
import { D, P, S, dilemmaList, raiseRequirements } from '../define';

// The dilemmas of set 67, 60S (#1845, part 1 of #1825): the 15 titles that fit the families and read no new
// fact of the table, and the six that read a new fact or use a new Resolve op (#1846, part 2).

const { models, dilemma } = dilemmaList();

const ATTRS: Attr[] = [0, 1, 2];
const isHost = keywordIs('host');

// ---- Random selections ----

// "You may exchange them with an equal number of your personnel aboard your ship at this mission … If no personnel were
// exchanged by this dilemma, the selected personnel are stopped." (#3310): the exchange is the player's, offered at the
// table only; the search and the label see three stops.
dilemma(
  'Alice in Wonderland',
  P,
  2,
  'random-select',
  selectRandom(3, (s, sel) => {
    if (!s.exchange(sel)) s.stop(sel);
  }),
);

// No family fits: the bot chooses the parity of Cunning that stops more of the three, even on a tie.
dilemma(
  'Cunning Illusion',
  D,
  1,
  'random-select',
  selectRandom(3, (s, sel) => {
    const even = sel.filter((k) => s.attr(k, 1) % 2 === 0);
    const odd = sel.filter((k) => s.attr(k, 1) % 2 !== 0);
    const hit = odd.length > even.length ? odd : even;
    s.label(`Chose ${hit === odd ? 'odd' : 'even'} Cunning`);
    s.stop(hit);
  }),
);

dilemma(
  'Emergency Surgery',
  D,
  1,
  'random-select',
  selectRandom(3, (s, sel) => {
    const met = s.check(
      sel,
      sel.map((k) => s.hasSkill(k, sk('biology'), sk('medical'))),
      'Biology or Medical',
    );
    if (met.some(Boolean)) {
      s.trace?.('  one of the selected has Biology or Medical: no effect');
      return;
    }
    s.kill(s.botChoice(sel));
  }),
);

dilemma(
  'Frozen in Place',
  P,
  0,
  'random-select',
  selectRandom(2, (s, sel) => {
    const total = sel.reduce((sum, k) => sum + ATTRS.reduce((t, a) => t + s.attr(k, a), 0), 0);
    if (s.checkTogether(sel, total < 36, 'total attributes<36', 'the selected personnel')) s.stop(sel);
    else s.kill(s.botChoice(sel));
  }),
);

dilemma('Slide Bolt', P, 2, 'random-select', (s) => {
  const n = s.unstopped().filter((k) => s.hasSkill(k, sk('physics')) && s.attr(k, 1) < 7).length;
  s.stop(s.select(n ? n : 3));
});

dilemma('Unwarranted Interrogation', D, 3, 'random-select', (s) => {
  const n = s.unstopped().filter((k) => s.hasSkill(k, sk('security')) && !s.hasSkill(k, sk('honor'))).length;
  if (n) s.stop(s.select(n));
  else botChooses(1, 'kill')(s);
});

// No family fits: the bot names the attribute whose most common value the most personnel share, the
// first on a tie, then the value of one selected personnel stops every other personnel who shares it.
dilemma('Urgent Search', D, 4, 'random-select', (s) => {
  const ks = s.unstopped();
  const shared = (a: Attr) => {
    const counts = new Map<number, number>();
    for (const k of ks) counts.set(s.attr(k, a), (counts.get(s.attr(k, a)) ?? 0) + 1);
    return Math.max(0, ...counts.values());
  };
  const named = ATTRS.reduce((best, a) => (shared(a) > shared(best) ? a : best), 0 as Attr);
  s.label(`Named ${ATTR_NAMES[named]}`);
  const [sel] = s.select(1);
  if (sel === undefined) return;
  s.stop(s.unstopped().filter((k) => k !== sel && s.attr(k, named) === s.attr(sel, named)));
});

// ---- Unless ----

// "Unless you have 2 Anthropology and 2 Physics or Honor, Science, Security, and Cunning>34, place this card on your
// ship." A space dilemma, so the attempt is always aboard a ship. Its Damage, that the ship cannot move to a different
// mission, is the row of src/lib/cards/60s/chaotic-space.ts (#3283).
dilemma(
  'Chaotic Space',
  S,
  2,
  'unless',
  unless('2 Anthropology and 2 Physics or Honor, Science, Security, and Cunning>34', (s) =>
    s.notPlacedUnder('on your ship', 'placedOnShip'),
  ),
  { gap: 'the spend of four counters that removes it from the game is not modelled (#3284)' },
);

// goesUnder: false, never beneath this mission: each is placed in your core.
dilemma('Face Your Fate', S, 2, 'unless', unless('Law', stopRandom(1)), {
  goesUnder: false,
  placement: 'core',
  gap: 'the limit of seven counters acts past the attempt (#1478)',
});

// "When a card you own is about to prevent your personnel from being stopped by a dilemma, you must discard a card from
// hand to prevent that stop." (#3289): in the core, each prevent of a stop costs one more card (`preventStopCost`). A
// prevent of the whole dilemma (James T. Kirk Living Legend) is none: no stop is pending then.
dilemma('Ki-ty-ha', P, 2, 'unless', unless('Telepathy', stopRandom(1)), {
  goesUnder: false,
  placement: 'core',
  preventStopCost: { kind: 'fromHand', count: 1, text: 'a card' },
});

dilemma('Unwinnable Duel', P, 2, 'unless', unless('Intelligence', stopRandom(1)), {
  goesUnder: false,
  placement: 'core',
  placed: {
    // "When you place a dilemma beneath your mission (except during a mission attempt), the dilemma's owner returns
    // another dilemma beneath your mission to their dilemma pile." (#3290). The bot owns the dilemma and chooses, by the
    // owner's ruling on #3269: of the others beneath that mission, those of the titles with the most copies in its
    // dilemma pile, then of those the highest cost, then at random.
    'cards.placed': ({ others, pileCopies, pick }) => {
      if (!others.length) return undefined;
      const most = Math.max(...others.map((d) => pileCopies(d.title)));
      const common = others.filter((d) => pileCopies(d.title) === most);
      const highest = Math.max(...common.map((d) => d.cost));
      return pick(common.filter((d) => d.cost === highest)).id;
    },
  },
});

// No family fits: with the skills, the personnel who use them are stopped, as Overwhelmed does.
dilemma(
  "Major-General's Song",
  D,
  2,
  'own',
  (() => {
    const branches = req('Biology, Geology, and Science');
    return (s) => {
      if (!s.has(branches)) s.stopAll();
      else s.stop(s.skillUsers(branches[0]));
    };
  })(),
);

dilemma("Pandora's Box", S, 2, 'unless', unless('Diplomacy, Navigation, and Treachery or Intelligence, Leadership, and Officer', stopAll), {
  assumption: 'the bot commands no ship at the mission, so it goes under',
});

dilemma(
  "Pools of Mak'ala",
  P,
  3,
  'unless',
  (() => {
    const branches = req('2 Exobiology and Cunning>32');
    return unlessGroup(
      (s) => s.has(branches) || s.unstopped().some((k) => isHost(s, k)),
      (s) => {
        s.returnToHand(s.select(1));
        s.stopAll();
      },
      '2 Exobiology and Cunning>32 or a Host',
    );
  })(),
);

dilemma(
  'You Need Therapy!',
  D,
  2,
  'unless',
  (() => {
    const branches = req('3 Leadership');
    return (s) => {
      s.label('Discarded an Infiltrator');
      if (s.has(branches)) s.trace?.('  the group has 3 Leadership: no effect');
      else s.stopAll();
    };
  })(),
  {
    category: '4f',
    assumption: 'the bot always discards an Infiltrator whose skills, except Intelligence, the group lacks',
  },
);

// ---- A new fact of the table or a new Resolve op (#1846) ----

// goesUnder: false: it is placed on the mission, as Insurrection is. Its +2 for each affiliation icon lasts as long as it
// lies there (#3267, `raisesRequirements`): a later attempt there and the completion read it. The completion half, "When
// you complete this mission, this dilemma is overcome", is its card definition (`src/lib/cards/60s/crossroads.ts`).
const CROSSROADS_RAISE = { minPoints: 0, amount: 2, below: Infinity, perIcon: true as const };
dilemma('Crossroads', D, 1, 'changes-later', raiseRequirements(CROSSROADS_RAISE), {
  goesUnder: false,
  placement: 'placedOn',
  raisesRequirements: CROSSROADS_RAISE,
});

/** "Unless you have three personnel who do not have an attribute>6." */
const threeOfSixOrLess = (s: PlayState) => s.unstopped().filter((k) => ATTRS.every((a) => s.attr(k, a) <= 6)).length >= 3;

/** The missions that count for the mirror pair (#1846): the player's of `mine`, and the bot's incomplete ones of the other kind. */
const missionCount = (a: PileAttempt, mine: 'planet' | 'space') =>
  (mine === 'planet' ? (a.table.planetMissions ?? 0) : (a.table.spaceMissions ?? 0)) +
  (a.botMissions?.[mine === 'planet' ? 'space' : 'planet'] ?? 0);

const BOT_MISSIONS_GAP =
  "the bot's missions are those of its deck's Missions: section, all incomplete; the Chula pile has no deck, so the bot commands none";

const mirror = (mine: 'planet' | 'space') =>
  unlessGroup(
    threeOfSixOrLess,
    (s) => {
      const n = missionCount(s.attempt, mine);
      if (n) s.stop(s.select(n));
    },
    'three personnel with no attribute>6',
  );

const cost3WhenEmpty = (a: PileAttempt) => (a.table.underMission.length ? 6 : 3);

dilemma('Interdimensional Aperture', S, 6, 'unless', mirror('planet'), { cost: cost3WhenEmpty, gap: BOT_MISSIONS_GAP });

dilemma('Stupid Cave Mission', P, 6, 'unless', mirror('space'), { cost: cost3WhenEmpty, gap: BOT_MISSIONS_GAP });

dilemma(
  'Status Report',
  D,
  3,
  'choose',
  playerStops((s) => (s.attempt.table.songsUnderMissions ?? 0) + (s.attempt.botSongCards ?? 0)),
  {
    gap: "the bot's Song cards are the different ones of its deck's Deck: section, taken as in its core or discard pile; the Chula pile has none",
  },
);

// The table offers the destroy at the reveal (#3309, `revealOffer`), and the Resolve reads the core as it stands after it.
dilemma(
  'Kobayashi Maru Scenario',
  D,
  2,
  'choose',
  (s) => {
    const n = s.attempt.table.coreNonRitualEvents ?? 0;
    if (n) s.kill(s.playerChooses(s.unstopped(), n));
  },
  { revealOffer: 'destroyCoreEvents' },
);

dilemma(
  'Jailbreak',
  D,
  3,
  'own',
  both(
    unlessSelected(2, 'Physics or Cunning>13', (s, sel) => s.topOfDeck(sel)),
    unless('Law or 3 Security', stopAll),
  ),
);

export const SET_60S_MODELS = models;
