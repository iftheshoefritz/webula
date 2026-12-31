import {
  affiliationIs,
  allButOne,
  attrAbove,
  attrBelow,
  botChooses,
  chooseOrElse,
  either,
  described,
  handWeapons,
  hasAny,
  killRandom,
  killRandomThenStopAll,
  noEffect,
  playerStops,
  req,
  selectEachWith,
  selectRandom,
  selectUntil,
  sk,
  stopAll,
  stopRandom,
  unless,
  unlessGroup,
  whoHas,
} from '../families';
import { Attr, skillName } from '../play';
import { DilemmaModel } from '../model';
import {
  D,
  NAMEABLE,
  P,
  S,
  addableModels,
  dilemmaList,
  discardToRaise,
  lowCost,
  mostHeldSkill,
  raiseRequirements,
  speciesKey,
} from '../define';

// The 33 titles of Cardassian in Gamma Quadrant (Matthias Weller, 2026 European Continental) that Think
// Tank 50's lacks: the second pilot pile of #1320.

const { models, dilemma } = dilemmaList();

const isCardassian = affiliationIs('cardassian');

// "Unless you have **Navigation and Weapons>7** or **this mission is a [Nebula] mission**, place your ship at a Nebula
// mission." Navigation is the group's, checked as a branch (#2416: `has`), so a change of requirements reaches it; the
// ship's Weapons is no personnel's attribute, so it stays a plain test, read first: without it, no skill meets the
// requirement, and Overwhelmed stops no Navigation personnel.
const navigation = req('Navigation');
dilemma('Alternatives to Fighting', S, 3, 'own', (s) => {
  if (s.attempt.mission.nebula) return;
  if ((s.attempt.ship?.weapons ?? 0) > 7 && s.has(navigation)) return;
  if (s.attempt.table.nebulaMission ?? true)
    s.move(s.unstopped()); // the ship goes to a Nebula mission, with its crew
  else s.stopAll(); // no Nebula mission to go to; the Damage on the ship is dropped (#1478)
});

// "Unless you have **Honor or Treachery**, all your personnel are stopped. If you have two or more personnel who have Honor or Treachery, randomly
// select all but one of those personnel to be stopped." (#2415: `whoHas`)
dilemma('An Issue of Trust', D, 4, 'all-but-one', allButOne(whoHas('Honor or Treachery')));

dilemma('Archaic Snare', S, 4, 'unless', unless('Archaeology, 2 Security, and Cunning>32 or 3 Engineer, Navigation, and Physics', stopAll));

dilemma(
  'Artistic License',
  D,
  2,
  'choose',
  playerStops((s) => {
    const under = new Set(s.attempt.table.underMission);
    for (const title of s.faced.slice(0, -1)) under.add(title);
    return under.size;
  }),
  { assumption: 'every dilemma faced before it in this stack counts as beneath the mission (#1518)' },
);

// "Choose a personnel who has **Treachery** or **Integrity<4** to be stopped. If you cannot, randomly select a personnel
// to be killed." The skill is read as a requirement (#2414: `whoHas`); the parser reads no "<", and a change of
// requirements replaces only skills, so the attribute stays a plain test.
dilemma('Back Room Dealings', D, 2, 'choose-or-else', chooseOrElse(either(whoHas('Treachery'), attrBelow(0, 4)), killRandom(1)));

dilemma(
  'Back to Basics',
  D,
  4,
  'assumed-fires',
  (s) => {
    s.label('Shuffled back 14 personnel and ships');
    s.stopAll();
  },
  { category: '6', assumption: "the bot's discard pile holds 14 or more personnel and ships" },
);

dilemma(
  'Becalmed',
  D,
  0,
  'select-each-with',
  selectEachWith(
    3,
    described('Integrity, Cunning or Strength > 6', (s, k) => ([0, 1, 2] as Attr[]).some((a) => s.attr(k, a) > 6)),
    'stop',
  ),
  { cost: (a) => a.mission.span },
);

dilemma(
  'Center of Attention',
  D,
  3,
  'unless',
  unlessGroup(
    (s) =>
      s.has(req('3 Security')) ||
      (handWeapons(s) > 0 && s.has(req('Cunning>28'))) ||
      s.unstopped().some((k) => /\bquark\b/i.test(s.name(k))),
    (s) => {
      s.kill(s.botChoice(s.unstopped().filter((k) => s.hasSkill(k, sk('treachery')))));
      s.stopAll();
    },
    '3 Security or a Hand Weapon and Cunning>28 or Quark',
  ),
);

dilemma(
  'Chula: The Dice',
  D,
  3,
  'unless',
  unlessGroup(
    (s) => {
      const ks = s.unstopped();
      return ks.some(
        (a) =>
          s.attrAsRequired(a, 0) > 6 &&
          ks.some((b) => b !== a && s.attrAsRequired(b, 1) > 6 && ks.some((c) => c !== a && c !== b && s.attrAsRequired(c, 2) > 6)),
      );
    },
    stopAll,
    'Integrity>6, Cunning>6 and Strength>6 on three personnel',
  ),
);

// "Choose a personnel who has **Intelligence** or **Transporters** to be stopped. If you cannot, randomly select a
// personnel to be killed." (#2414: `whoHas`)
dilemma('Covert Extraction', S, 1, 'choose-or-else', chooseOrElse(whoHas('Intelligence or Transporters'), killRandom(1)));

dilemma('Cutting Remark', D, 2, 'random-select', stopRandom(1));

dilemma('Divisive Patron', D, 1, 'no-effect', noEffect, { gap: 'the cost change acts at later attempts' });

dilemma('Excalbian Drama', P, 0, 'discard-to-raise', discardToRaise(0), {
  category: '4a',
  assumption: 'the bot discards up to 3 cards, or 6 once you have completed a mission',
});

dilemma('Fesarius Bluff', S, 0, 'discard-to-raise', discardToRaise(1), {
  category: '4a',
  assumption: 'the bot discards up to 3 cards, or 6 once you have completed a mission',
});

dilemma('Full Security Alert', D, 3, 'random-select', (s) => {
  const security = s.unstopped().filter((k) => s.hasSkill(k, sk('security')));
  const [k] = s.select(1, security);
  if (k === undefined) return;
  s.stop([k]);
  if (s.group[k].cost <= 2)
    s.stop(
      s.select(
        2,
        security.filter((j) => j !== k),
      ),
    );
});

dilemma('Garak Has Some Issues', D, 4, 'bot-names', (s) => {
  const named = mostHeldSkill(s, NAMEABLE);
  s.label(`Named ${skillName(named)}`);
  const sel = s.select(3);
  s.stop(sel.filter((k) => s.skill(k, named) > 0));
  s.kill(sel.filter((k) => s.alive[k] && isCardassian(s, k)));
});

dilemma('Gomtuu Shock Wave', S, 3, 'unless', unless('2 Diplomacy and Integrity>32 or Telepathy and Integrity>35', stopAll));

// "Choose a personnel who has **Diplomacy** or **Integrity>6** to be stopped. If you cannot, randomly select a personnel
// to be killed." The skill is read as a requirement (#2414: `whoHas`); a change of requirements replaces only skills.
dilemma("Guess Who's Coming to Dinner?", D, 2, 'choose-or-else', chooseOrElse(either(whoHas('Diplomacy'), attrAbove(0, 6)), killRandom(1)));

dilemma(
  'Inquest',
  S,
  3,
  'select-until',
  selectUntil(
    (s, sel) => sel.reduce((t, k) => t + s.group[k].skillDots, 0) >= 8,
    (s, sel) => s.stop(sel),
  ),
);

// goesUnder: false, never beneath this mission: it is placed on the mission, and when the mission is completed it goes beneath another mission.
// The +10 lasts as long as it lies on the mission (#3190, `raisesRequirements`): a later attempt there and the completion read it.
const INSURRECTION_RAISE = { minPoints: 30, amount: 10, below: 32 };
dilemma('Insurrection', D, 0, 'changes-later', raiseRequirements(INSURRECTION_RAISE), {
  cost: () => 1,
  goesUnder: false,
  placement: 'placedOn',
  raisesRequirements: INSURRECTION_RAISE,
  gap: 'when the mission is completed, it is not placed beneath your incomplete non-headquarters mission',
});

// "Choose a personnel who has **Astrometrics** or **Navigation** to be stopped. If you cannot, randomly select a
// personnel to be killed." (#2414: `whoHas`)
dilemma('Magnetic Field Disruptions', S, 1, 'choose-or-else', chooseOrElse(whoHas('Astrometrics or Navigation'), killRandom(1)));

dilemma(
  'Miner Revolt',
  P,
  3,
  'select-until',
  selectUntil(
    (s, sel) => sel.reduce((t, k) => t + s.group[k].cost, 0) >= 6,
    (s, sel) => s.stop(sel),
  ),
);

// "Unless you have **an Acquisition personnel who has Integrity<4** or **choose a Hologram to be placed in your discard
// pile**, all your personnel are stopped." Acquisition is read on that one personnel as a requirement (#2416: `whoHas`);
// the parser reads no "<", and a change of requirements replaces only skills, so the Integrity stays a plain test.
const acquisition = whoHas('Acquisition');
dilemma('Nothing to Lose', D, 4, 'own', (s) => {
  const ks = s.unstopped();
  if (ks.some((k) => s.attr(k, 0) < 4 && acquisition(s, k))) return;
  const hologram = ks.find((k) => s.group[k].hologram && s.meetsWithout([k]));
  if (hologram !== undefined) s.kill([hologram]);
  else s.stopAll();
});

// "Randomly select a personnel with **Diplomacy** or **Security**. Then choose a different personnel of the same
// species. Those personnel are stopped." (#2416: `whoHas`)
const diplomacyOrSecurity = whoHas('Diplomacy or Security');
dilemma(
  'Ominous Presence',
  D,
  4,
  'own',
  (s) => {
    const [k] = s.select(
      1,
      s.unstopped().filter((j) => diplomacyOrSecurity(s, j)),
    );
    if (k === undefined) return;
    const same = s.unstopped().filter((j) => j !== k && speciesKey(s, j) === speciesKey(s, k));
    s.stop([k, ...s.playerChooses(same)]);
  },
  {
    cost: (a) => {
      const counts = new Map<string, number>();
      for (const p of a.personnel) counts.set(p.species.join('/'), (counts.get(p.species.join('/')) ?? 0) + 1);
      return Math.max(...counts.values()) >= 5 ? 2 : 4;
    },
  },
);

// "Choose a **Leadership** or **Security** personnel to be stopped. Then choose an **Engineer** or **Programming**
// personnel to be stopped." (#2415: `whoHas`)
const leadershipOrSecurity = whoHas('Leadership or Security');
const engineerOrProgramming = whoHas('Engineer or Programming');
dilemma(
  'Pitching In',
  D,
  4,
  'choose',
  (s) => {
    s.stop(s.playerChooses(s.stoppable().filter((k) => leadershipOrSecurity(s, k))));
    s.stop(s.playerChooses(s.stoppable().filter((k) => engineerOrProgramming(s, k))));
  },
  { cost: (a) => (lowCost(a) >= 4 ? 1 : 4) },
);

dilemma(
  'Racial Tension',
  D,
  0,
  'random-select',
  selectRandom(2, (s, sel) => {
    if (sel.length === 2 && speciesKey(s, sel[0]) !== speciesKey(s, sel[1])) s.stop(sel);
  }),
);

dilemma(
  'Rogue Borg Ambush',
  P,
  3,
  'unless',
  unlessGroup(
    (s) => s.has(req('Intelligence and Cunning>35')) || (handWeapons(s) > 0 && s.has(req('Strength>35'))),
    killRandomThenStopAll,
    'Intelligence and Cunning>35 or a Hand Weapon and Strength>35',
  ),
);

dilemma(
  'Royale Casino: Craps',
  D,
  2,
  'unless',
  unlessGroup((s) => s.attempt.table.handHasCunning7Or11, stopAll, 'a personnel with Cunning 7 or 11 in hand'),
  {
    category: '2',
    assumption: 'you have more points; the points the bot may score later are dropped (#1478)',
  },
);

dilemma('Shaken Confidence', D, 4, 'unless', unless('2 Intelligence', stopRandom(3)), {
  category: '1',
  assumption: "the bot's core holds no Paranoia event, so the cost stays 4",
});

dilemma(
  'Tactical Disadvantage',
  S,
  2,
  'assumed-fires',
  (s) => {
    s.label('Revealed ships with more Weapons than your Shields');
    killRandomThenStopAll(s);
  },
  { category: '4d', assumption: "the ships in the bot's hand always have more Weapons" },
);

// No family fits: at reveal, the bot takes the planet dilemma beneath the player's missions that does the
// attempt most harm, and faces it next (#1518).
const talosianFits = (m: DilemmaModel) => m.kind !== 'space';
const NO_TITLES: string[] = [];
dilemma(
  'Talosian Trial',
  P,
  0,
  'adds-dilemma',
  (s) => {
    const added = s.addBestOnTop(addableModels(s.attempt.table.underPlayerMissions ?? NO_TITLES, talosianFits));
    if (added) s.label(`Added ${added}`);
  },
  {
    assumption: 'the bot chooses at reveal the planet dilemma beneath your missions that does the attempt most harm (#1518)',
    fetchesFrom: 'underMissions',
  },
);

dilemma("The Oracle's Punishment", D, 5, 'bot-chooses', botChooses(2, 'stop'));

// "Choose a personnel who has **Biology** or **Medical** to be stopped. If you cannot, randomly select a personnel to be
// killed." (#2414: `whoHas`)
dilemma('Triage', P, 1, 'choose-or-else', chooseOrElse(whoHas('Biology or Medical'), killRandom(1)));

export const CARDASSIAN_GQ_MODELS = models;
