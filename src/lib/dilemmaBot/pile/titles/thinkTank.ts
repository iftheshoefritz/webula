import { BOT_SKILLS } from '../../requirements';
import {
  allButOne,
  anyOfAffiliation,
  botChooses,
  brigRandom,
  chooseOrElse,
  hasAny,
  killRandom,
  loseShip,
  noEffect,
  playerStops,
  selectRandom,
  selectUntil,
  sk,
  stopAll,
  stopRandom,
  thenReturns,
  unless,
  unlessGroup,
  whoHas,
} from '../families';
import { Attr, ATTR_NAMES, skillName } from '../play';
import { DilemmaModel } from '../model';
import { CORE_EVENTS, D, NAMEABLE, P, S, UNNAMEABLE, addableModels, dilemmaList, lowCost, mostHeldSkill, speciesKey } from '../define';

// The 45 titles of Think Tank 50's (Matt S, 2026 Trek Masters), the first pilot pile of #1320.

const { models, dilemma } = dilemmaList();

dilemma(
  'Adopted Authority',
  D,
  3,
  'random-select',
  selectRandom(1, (s, [k]) => {
    if ([0, 1, 2].some((a) => s.attr(k, a as Attr) < 5)) s.stop([k]);
    else {
      s.stop([
        k,
        ...s.select(
          1,
          s.unstopped().filter((j) => j !== k),
        ),
      ]);
      s.returnsToPile();
    }
  }),
);

dilemma(
  'Agonizing Encounter',
  D,
  5,
  'own',
  (s) => {
    const missions = s.attempt.table.missionSkills;
    if (!missions.length) return;
    const named = NAMEABLE.concat(UNNAMEABLE).reduce((best, i) =>
      missions.filter((m) => m.includes(i)).length > missions.filter((m) => m.includes(best)).length ? i : best,
    );
    const count = missions.filter((m) => m.includes(named)).length;
    s.label(`Named ${skillName(named)}`);
    s.stop(s.select(count));
  },
  { cost: (a) => Math.max(0, 5 - a.table.headquarters) },
);

dilemma(
  'An Old Debt',
  D,
  3,
  'unless',
  unless('Biology, Physics, and Cunning>32 or Intelligence and 2 Medical', killRandom(1, hasAny('leadership'))),
);

dilemma('Artificial Ability', D, 2, 'bot-names', (s) => {
  const stopsOf = (a: Attr) => s.unstopped().filter((k) => s.attr(k, a) > 7);
  const breaks = ([0, 1, 2] as Attr[]).filter((a) => !s.meetsWithout(stopsOf(a)));
  const named = breaks[0] ?? ([0, 1, 2] as Attr[]).reduce((best, a) => (stopsOf(a).length > stopsOf(best).length ? a : best));
  s.label(`Named ${ATTR_NAMES[named]}`);
  s.stop(stopsOf(named));
});

dilemma(
  'Chula: The Chandra',
  D,
  4,
  'select-until',
  selectUntil(
    (s, sel) => sel.length > 1 && s.group[sel[sel.length - 1]].cost >= s.group[sel[0]].cost,
    (s, sel) => s.stop(sel),
  ),
);

dilemma(
  'Counterinsurgency Program',
  D,
  2,
  'bot-names',
  (s) => {
    const named = s.lackedSkills(NAMEABLE).slice(0, 2);
    if (!named.length) {
      s.trace?.('  the group has every skill the bot can name: no effect');
      return;
    }
    s.label(`Discarded ${named.length} event${named.length === 1 ? '' : 's'}. Named ${named.map(skillName).join(', ')}`);
    s.stopAll();
  },
  { category: '4b', assumption: 'the bot discards up to 2 events and names skills you lack' },
);

dilemma('Dereliction of Duty', D, 0, 'changes-later', (s) => {
  s.abilitiesOff = true;
  s.trace?.('  the personnel cannot use their abilities until the end of the attempt');
});

dilemma('Discommendation', D, 2, 'any-of-affiliation', anyOfAffiliation('klingon'));

dilemma(
  "Dragon's Teeth",
  D,
  3,
  'random-select',
  selectRandom(2, (s, sel) => {
    const total = sel.reduce((t, k) => t + s.group[k].cost, 0);
    if (total <= s.attempt.table.handSize) s.kill(sel);
  }),
);

dilemma('Equipment Malfunction', D, 1, 'no-effect', noEffect, { gap: 'equipment is not part of the attempt the bot reads' });

// "Randomly select personnel until you select a **Telepathy** personnel or the selected personnel have **any
// attribute>20**." A Telepathy personnel is one personnel who has it, read as a requirement (#2416: `whoHas`); the
// attributes stay a plain sum, since a change of requirements replaces only skills.
const telepathy = whoHas('Telepathy');
dilemma(
  'Ghosts of Reality',
  P,
  5,
  'select-until',
  selectUntil(
    (s, sel) => sel.some((k) => telepathy(s, k)) || ([0, 1, 2] as Attr[]).some((a) => sel.reduce((t, k) => t + s.attr(k, a), 0) > 20),
    (s, sel) => s.kill(sel),
  ),
);

// goesUnder: false, never beneath this mission: it is placed in your core, with the personnel it holds.
dilemma(
  'Hard Time',
  P,
  3,
  'random-select',
  selectRandom(1, (s, sel) => s.holdInCore(sel)),
  { goesUnder: false, placement: 'core' },
);

dilemma('Harsh Conditions', P, 3, 'changes-later', (s) => {
  const named: number[] = [];
  for (let h = 0; h < s.attempt.table.headquarters; h++) {
    const i = mostHeldSkill(
      s,
      BOT_SKILLS.map((_, j) => j).filter((j) => !named.includes(j)),
    );
    named.push(i);
    s.blockedSkills.add(i);
  }
  if (named.length) s.label(`Named ${named.map(skillName).join(', ')}`);
});

dilemma(
  "He Wasn't Nice",
  D,
  0,
  'bot-chooses',
  (s) => {
    const [k] = s.botChooses(s.unstopped());
    const title = s.name(k);
    s.label(`Named ${title}`);
    s.kill(s.unstopped().filter((j) => s.name(j) === title));
  },
  { cost: () => 5 },
);

// "Unless you **place a personnel with Exobiology or Medical on that planet**, all your personnel are stopped." The
// personnel placed is one personnel who has the skill, read as a requirement (#2416: `whoHas`).
const exobiologyOrMedical = whoHas('Exobiology or Medical');
dilemma('Hippocratic Oath', D, 3, 'own', (s) => {
  const candidates = s.unstopped().filter((k) => exobiologyOrMedical(s, k));
  const keeps = candidates.find((k) => s.meetsWithout([k]));
  if (keeps !== undefined) s.move([keeps]);
  else s.stopAll(); // a placed personnel cannot save the attempt: stopping all does no lasting damage
});

dilemma('Identity Theft', D, 4, 'own', (s) => {
  const copies = s.attempt.table.discardCopiesMax;
  const title = s.attempt.table.discardCopiesTitle;
  if (copies >= 1 && title) s.label(`Named ${title}`);
  if (copies >= 1) s.stop(s.playerChooses(s.stoppable()));
  if (copies >= 2) s.kill(s.select(1));
  if (copies >= 3) s.stopAll();
});

dilemma(
  'In Development',
  D,
  6,
  'random-select',
  (s) => {
    const low = s.unstopped().filter((k) => s.group[k].cost <= 2);
    const [kept] = s.select(1, low);
    s.stop(low.filter((k) => k !== kept));
  },
  { cost: (a) => Math.max(0, 6 - a.table.headquarters) },
);

// "If your opponent has a captive in his or her brig, this dilemma is cost -3. Take a personnel you own from an opponent's
// brig (he or she joins this mission attempt). Then your opponent chooses a different personnel to be placed in his or
// her brig." (#3189). The bot's captives are the player's personnel in its brig (`PileAttempt.botBrig`): "your captive"
// is an opponent's personnel in your brig (Rulebook v4, Brig and Captives, p. 14). The "Take" is the player's, who
// faces the dilemma, as the player facing Command Decisions makes its "Choose" (Execute Orders › Facing Dilemmas,
// p. 12); the model takes the most valuable captive for the player (the gap). The freed personnel joins before the bot
// chooses, and the bot never chooses it. With an empty brig it costs 6, and the bot only chooses.
dilemma(
  'Inequitable Exchange',
  D,
  6,
  'bot-chooses',
  (s) => {
    const captives = s.captives();
    if (!captives.length) return botChooses(1, 'brig')(s);
    const freed = captives.reduce((best, k) => (s.value(k) > s.value(best) ? k : best));
    s.join(freed);
    s.brig(
      s.botChoice(
        s.unstopped().filter((k) => k !== freed),
        1,
      ),
    );
  },
  {
    cost: (a) => (a.botBrig?.length ? 3 : 6),
    category: '7',
    gap: "the player's choice among several captives: the model takes the most valuable one",
  },
);

// goesUnder: false, never beneath this mission: it is placed in your core.
dilemma('Inferiority', D, 3, 'no-effect', noEffect, {
  goesUnder: false,
  placement: 'core',
  placed: {
    // "When your personnel begin a mission attempt, your opponent may remove this dilemma from the game to draw three
    // extra dilemmas and spend three extra in total cost on dilemmas." (#3191, 1.b). The bot's "may": it uses a copy
    // when its pile holds more cards than the draw so far, so the three extra draws are sure to take at least one more
    // dilemma, and keeps the copy for a later attempt otherwise. It reads only the size of its pile. The case of a pile
    // of the draw or fewer, where the extra spend alone would let it afford a dilemma it drew, is left out. A second
    // copy reads the draw the first one raised, so the bot uses both at once only with a pile larger than N + 3.
    'attempt.begins': (begins) => {
      if (begins.pileSize <= begins.draw) return;
      begins.change(3, 3);
      begins.removeFromGame();
    },
  },
});

// "Choose a personnel who has **Transporters** to be stopped, then place this dilemma in your core." (#2414: `whoHas`)
// goesUnder: false, never beneath this mission: it is placed in your core, whether or not a personnel is stopped.
dilemma('Ingenious Jury-rig', D, 3, 'choose-or-else', chooseOrElse(whoHas('Transporters'), null), { goesUnder: false, placement: 'core' });

dilemma(
  'Intimidation',
  D,
  4,
  'select-until',
  selectUntil(
    (s, sel) => sel.length > 1 && speciesKey(s, sel[sel.length - 1]) !== speciesKey(s, sel[0]),
    (s, sel) => s.stop(sel),
  ),
);

dilemma('Moral Choice', D, 2, 'any-of-affiliation', anyOfAffiliation('federation'));

dilemma(
  'More of Gravy Than of Grave',
  D,
  4,
  'random-select',
  selectRandom(3, (s, sel) => {
    const rest = s.unstopped().filter((k) => !sel.includes(k));
    const covered = BOT_SKILLS.every((_, i) => !sel.some((k) => s.skill(k, i) > 0) || rest.some((k) => s.skill(k, i) > 0));
    if (!covered) s.stop(sel);
  }),
);

dilemma('Necessary Execution', P, 5, 'bot-chooses', (s) => {
  s.kill(s.botChoice(s.unstopped(), s.attempt.table.completedSpaceMission ? 1 : 2));
});

dilemma('Occupational Hazards', D, 3, 'unless', unless('2 Acquisition or 2 Treachery', thenReturns(killRandom(1))));

dilemma('Old Differences', D, 4, 'random-select', stopRandom(2), { cost: (a) => (a.mission.points <= 35 ? 3 : 4) });

dilemma(
  'Outclassed',
  S,
  3,
  'unless',
  unlessGroup((s) => !!s.attempt.ship && (s.attempt.ship.range > 8 || s.attempt.ship.weapons > 8), stopAll, 'Range>8 or Weapons>8'),
  { gap: '"unused" Range is read as the ship\'s printed Range' },
);

// No family fits: the bot consumes the fewest dilemmas from the top of its pile that make the group fail
// Cunning>15+10×consumed, when its pile holds that many (#1518).
dilemma(
  'Outmatched',
  P,
  1,
  'bot-consumes',
  (s) => {
    const cunning = s.requirementTotal(1);
    const needed = Math.max(0, Math.ceil((cunning - 15) / 10));
    const available = s.attempt.botPile?.length ?? Infinity;
    if (needed > available) {
      s.trace?.(`  Cunning ${cunning}: the pile holds ${available}, too few to consume: no effect`);
      return;
    }
    if (needed) s.label(`Consumed ${needed} dilemma${needed === 1 ? '' : 's'}`);
    s.stopAll();
  },
  { assumption: 'the bot consumes from the top of its pile, as many as make Cunning>15 fail (#1518)' },
);

// "Unless you have **Leadership or Officer**, all your personnel are stopped. If you have two or more personnel who have Leadership or Officer, randomly
// select all but one of those personnel to be stopped." (#2415: `whoHas`)
dilemma('Personal Duty', S, 2, 'all-but-one', allButOne(whoHas('Leadership or Officer')));

// goesUnder: false, never beneath this mission: it returns to the dilemma pile once played.
dilemma('Polywater Intoxication', D, 0, 'choose', playerStops(1), {
  cost: (a) => (a.personnel.length >= 6 ? 3 : 0),
  goesUnder: false,
  placement: 'pileBottom',
});

dilemma(
  'Restricted Area',
  D,
  3,
  'own',
  (s) => {
    const [k] = s.select(1);
    if (s.live - 1 < 9) {
      s.stop([k]);
      return;
    }
    s.brig([k]);
    s.brig(s.select(1));
    if (s.live >= 10) s.brig(s.select(1));
  },
  { assumption: '"nine personnel remaining" is nine or more, counted after the first is selected (#1518)' },
);

// Still 'no-effect', so the search leaves it out, but the bot makes its choice for the label (#1574).
dilemma(
  'Secret Identity',
  D,
  0,
  'no-effect',
  (s) => {
    s.botChoice(s.unstopped());
  },
  {
    assumption: 'the player replaces the chosen personnel with an identical copy, so the attempt does not change (#1518)',
  },
);

dilemma('Swashbuckler at Heart', D, 2, 'no-effect', noEffect, { gap: "it reads only the player's hand" });

dilemma(
  'Sylvia',
  P,
  8,
  'unless',
  unless('2 Leadership, Officer, Security, and Cunning>38 or 2 Engineer, Programming, and 2 Science', brigRandom(2)),
  {
    cost: () => 8 - CORE_EVENTS,
    category: '1',
    assumption: "the bot's core holds 6 events",
  },
);

dilemma(
  "The Alien's Graveyard",
  D,
  6,
  'random-select',
  selectRandom(3, (s, sel) => {
    const low = sel.filter((k) => s.group[k].cost <= 2);
    if (low.length) s.kill(low);
    else s.brig(s.botChoice(sel));
  }),
  { cost: (a) => Math.max(0, 6 - lowCost(a)) },
);

dilemma(
  "The Dal'Rok",
  D,
  3,
  'unless',
  unlessGroup(
    (s) => s.unstopped().reduce((t, k) => t + s.group[k].cost, 0) > 17,
    thenReturns((s) => s.kill(s.select(s.attempt.table.headquarters))),
    'total cost>17',
  ),
);

dilemma(
  'The Killing Game',
  S,
  8,
  'unless',
  unless('2 Engineer, 2 Medical, and Cunning>38 or 2 Diplomacy, Leadership, and 2 Physics', brigRandom(2)),
  {
    cost: () => 8 - CORE_EVENTS,
    category: '1',
    assumption: "the bot's core holds 6 events",
  },
);

dilemma(
  'The Weak Will Perish',
  D,
  3,
  'random-select',
  selectRandom(1, (s, sel) => s.kill(sel)),
);

// goesUnder: false, never beneath this mission: it returns to the dilemma pile at the end of the turn.
dilemma('Timescape', D, 0, 'no-effect', noEffect, {
  goesUnder: false,
  placement: 'pileBottom',
  gap: 'it stops a later attempt at this mission, not this one',
});

dilemma(
  'Tsiolkovsky Infection',
  S,
  8,
  'unless',
  unless('2 Anthropology, 2 Programming, and Cunning>38 or 2 Biology, Exobiology, and 2 Medical', killRandom(3)),
  {
    cost: () => 8 - CORE_EVENTS,
    category: '1',
    assumption: "the bot's core holds 6 events",
  },
);

// "Choose a personnel who has **Acquisition** or **Intelligence** or **Law** or **Telepathy** to be stopped. If you
// cannot, all your personnel are stopped." (#2414: `whoHas`)
dilemma(
  'Unconventional Consideration',
  D,
  2,
  'choose-or-else',
  chooseOrElse(whoHas('Acquisition or Intelligence or Law or Telepathy'), stopAll),
);

// No family fits: at reveal, the bot takes the dilemma of cost 2 or less from its pile that does the
// attempt most harm, and faces it next (#1518).
const vaultFits = (m: DilemmaModel) => m.printedCost <= 2 && m.kind !== 'space';
const NO_TITLES: string[] = [];
dilemma(
  'Vault of Tomorrow',
  P,
  1,
  'adds-dilemma',
  (s) => {
    const added = s.addBestOnTop(addableModels(s.attempt.botPile ?? NO_TITLES, vaultFits));
    if (added) s.label(`Added ${added}`);
    s.returnsToPile();
  },
  { assumption: 'the bot chooses at reveal the dilemma of its pile that does the attempt most harm (#1518)', fetchesFrom: 'botPile' },
);

dilemma(
  'Well-Prepared Defenses',
  D,
  2,
  'bot-chooses',
  (s) => {
    s.label("Bot's missions: more points");
    s.stop(s.botChoice(s.stoppable()));
  },
  { category: '3', assumption: "the bot's missions are worth more points than yours" },
);

dilemma(
  'Where No One Has Gone Before',
  S,
  4,
  'unless',
  unless('Astrometrics, Navigation, Physics, and Cunning>34 or Exobiology, Leadership, Medical, and Integrity>32', (s) => {
    s.notPlacedUnder('to your core');
    s.loseShip();
  }),
);

dilemma(
  'Whisper in the Dark',
  P,
  8,
  'unless',
  unless('2 Geology, 2 Physics, and Cunning>38 or 2 Honor, 2 Officer, and Transporters', killRandom(3)),
  {
    cost: () => 8 - CORE_EVENTS,
    category: '1',
    assumption: "the bot's core holds 6 events",
  },
);

export const THINK_TANK_MODELS = models;
