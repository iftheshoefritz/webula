// Issue #2598 (batch 9 of #2361): the interrupts that, when your personnel is facing a dilemma, make him or her gain the
// skills of another personnel or card. Each is an attempt ability of the hand (`source: 'hand'`), offered on the revealed
// dilemma and between its actions, and its use plays it to the discard pile: "An interrupt is a card representing an
// important occurrence, which you destroy (place in your discard pile) after you play it." (Types of Cards › Interrupt,
// p. 5). Rulebook v4, Play and Draw Cards › Skills, p. 9: "If a personnel gains a skill he or she already has, it
// increases his or her level of that skill."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { findInstanceAnywhere, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf } from '../../../lib/attemptAbilities';
import { attributeOf, timedSkillsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, the crew of U.S.S. Relativity facing it, a
// Federation away team at Moab IV) with the cards of a test: `crew` at the end of the crew, `hand` at the end of the hand
// and `discard` in the discard pile.
const deal = (cards: { crew?: string[]; hand?: string[]; discard?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.discard ? { discard: rowsOf(...cards.discard) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) =>
  s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!.crew ?? [];
const inPlay = (s: GameState, name: string) => find(crewOf(s), name);
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const targetsOf = (s: GameState, title: string) => offersOf(s, title).map((o) => o.targetId);
const optionsOf = (s: GameState, title: string, targetId: string, step = 0) =>
  gainOptionsOf(s.table, gainStepsOf(offersOf(s, title)[0].ability)[step], targetId);
const attribute = (s: GameState, id: string, q: 'integrity' | 'cunning' | 'strength') =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), q);
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const resolve = (s: GameState): GameState => {
  const r = botResolveOf(s.table);
  if (!r.resolvable) throw new Error('not resolvable');
  const top = s.table.dilemmaStack[0];
  const action: TableAction = {
    type: 'resolveDilemma',
    dilemmaId: top.id,
    dilemma: "Bynars' Password",
    changes: r.changes,
    notes: r.notes,
    ...(r.move ? { move: r.move } : {}),
  };
  return run(s, action);
};
/** The table with the crew's card `id` stopped. */
const withStopped = (s: GameState, id: string): GameState => ({
  ...s,
  table: {
    ...s.table,
    missions: s.table.missions.map((m) => ({
      ...m,
      ships: m.ships.map((sh) => ({ ...sh, crew: (sh.crew ?? []).map((c) => (c.id === id ? { ...c, stopped: true } : c)) })),
    })),
  },
});
/** The interrupt was played to the discard pile, and the cost's card `costId`, if any, went there too. */
const played = (s: GameState, used: GameState, id: string, costId?: string) => {
  expect(used.table.hand.map((c) => c.id)).not.toContain(id);
  expect(used.table.discard.map((c) => c.id)).toContain(id);
  if (costId) expect(used.table.discard.map((c) => c.id)).toContain(costId);
  expect(used.table.hand.length).toBe(s.table.hand.length - (costId ? 2 : 1));
};

const WHOLE = [
  'Interspatial Fissures',
  'Shady Resources',
  'Rise to the Occasion',
  'Mission Briefing',
  'Protection of the Tal Shiar',
  'The Founder is Wise',
  'Ties of Blood and Water',
  'Long-Distance Assistance',
  'Dominion Hierarchy',
];
// The cards whose Order stays unmodelled: the row quotes the first clause only.
const FIRST_CLAUSE = ["I'm a Doctor, Not a Bricklayer", 'Secret Agenda'];

describe('the rows (#2598)', () => {
  it.each([...WHOLE, ...FIRST_CLAUSE])('%s quotes its game text, an interrupt of the hand while facing a dilemma', (title) => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === title)!;
    const text = row.text.toLowerCase();
    if (WHOLE.includes(title)) expect(gametextOf(title)).toBe(text);
    else expect(gametextOf(title).startsWith(`${text} order - `)).toBe(true);
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
    expect(gainStepsOf(row).length).toBeGreaterThan(0);
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('Interspatial Fissures (#2598)', () => {
  // Revised Janeway and Chakotay of the crew are [Voy] Treachery personnel; Harry Kim makes three.
  const s = deal({ crew: ['Harry Kim Remorseful Survivor'], hand: ['Interspatial Fissures'] });
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;
  const harry = inPlay(s, 'Harry Kim Remorseful Survivor').id;
  const fissures = find(s.table.hand, 'Interspatial Fissures').id;
  const tricorder = find(s.table.hand, 'Tricorder').id;

  it('is offered only to a personnel present with three other [Voy] Treachery personnel', () => {
    const targets = targetsOf(s, 'Interspatial Fissures');
    expect(targets).toContain(seven);
    // Harry Kim is one of the three: the others than him are two.
    expect(targets).not.toContain(harry);
    expect(targetsOf(deal({ hand: ['Interspatial Fissures'] }), 'Interspatial Fissures')).toEqual([]);
  });

  it('discards a card from hand, and gains a skill of a Treachery personnel present until the end of that dilemma', () => {
    expect(optionsOf(s, 'Interspatial Fissures', seven).map((o) => o.key)).toContain('skill:Transporters');
    const used = run(s, {
      type: 'useAttemptAbility',
      id: fissures,
      index: 0,
      targetId: seven,
      gains: ['skill:Transporters'],
      ids: [tricorder],
    });
    played(s, used, fissures, tricorder);
    expect(skillsGained(used, seven)).toEqual(['Transporters']);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBe(s.table.dilemmaStack[0].id);
    expect(skillsGained(resolve(used), seven)).toEqual([]);
    // The cost never discards the interrupt itself.
    expect(
      run(s, { type: 'useAttemptAbility', id: fissures, index: 0, targetId: seven, gains: ['skill:Transporters'], ids: [fissures] }),
    ).toBe(s);
  });
});

describe('Shady Resources (#2598)', () => {
  const s = deal({ hand: ['Shady Resources'] });
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;
  const tessa = inPlay(s, 'Tessa Omond Temporal Conspirator').id;
  const shady = find(s.table.hand, 'Shady Resources').id;
  const tricorder = find(s.table.hand, 'Tricorder').id;

  it('copies another Treachery personnel at this mission, never the target itself', () => {
    expect(optionsOf(s, 'Shady Resources', seven).map((o) => o.key)).toContain(tessa);
    expect(optionsOf(s, 'Shady Resources', tessa).map((o) => o.key)).not.toContain(tessa);
  });

  it('discards a card from hand and gains all skills until the end of that dilemma', () => {
    const used = run(s, { type: 'useAttemptAbility', id: shady, index: 0, targetId: seven, gains: [tessa], ids: [tricorder] });
    played(s, used, shady, tricorder);
    expect(skillsGained(used, seven)).toEqual(['Archaeology', 'Exobiology', 'Navigation', 'Programming', 'Transporters', 'Treachery']);
    expect(skillsGained(resolve(used), seven)).toEqual([]);
  });
});

describe('Rise to the Occasion (#2598)', () => {
  const s = deal({ crew: ['Marris'], hand: ['Rise to the Occasion'] });
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;
  const marris = inPlay(s, 'Marris').id;
  const rise = find(s.table.hand, 'Rise to the Occasion').id;
  const tricorder = find(s.table.hand, 'Tricorder').id;

  it('copies only a personnel present that costs 1 or less', () => {
    expect(optionsOf(s, 'Rise to the Occasion', seven).map((o) => o.key)).toEqual([marris]);
    // The crew's other personnel cost 2 or more.
    expect(offersOf(deal({ hand: ['Rise to the Occasion'] }), 'Rise to the Occasion')).toEqual([]);
  });

  it('discards a card from hand and gains all skills until the end of that dilemma', () => {
    const used = run(s, { type: 'useAttemptAbility', id: rise, index: 0, targetId: seven, gains: [marris], ids: [tricorder] });
    played(s, used, rise, tricorder);
    expect(skillsGained(used, seven)).toEqual(['Biology', 'Geology', 'Navigation', 'Physics', 'Security']);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBe(s.table.dilemmaStack[0].id);
  });
});

describe('Mission Briefing (#2598)', () => {
  const base = deal({ hand: ['Mission Briefing'] });
  const simmons = inPlay(base, 'Simmons').id;
  const s = withStopped(base, simmons);
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;
  const briefing = find(s.table.hand, 'Mission Briefing').id;
  const tricorder = find(s.table.hand, 'Tricorder').id;

  it('copies a stopped [Fed] personnel at the same mission, never an unstopped one', () => {
    expect(optionsOf(s, 'Mission Briefing', seven).map((o) => o.key)).toEqual([simmons]);
    // With no stopped personnel, no source.
    expect(offersOf(base, 'Mission Briefing')).toEqual([]);
  });

  it('discards a card from hand and gains all skills until the end of that dilemma', () => {
    const used = run(s, { type: 'useAttemptAbility', id: briefing, index: 0, targetId: seven, gains: [simmons], ids: [tricorder] });
    played(s, used, briefing, tricorder);
    expect(skillsGained(used, seven)).toEqual(['Archaeology', 'Astrometrics', 'Engineer', 'Science']);
    expect(skillsGained(resolve(used), seven)).toEqual([]);
  });
});

describe('Protection of the Tal Shiar (#2598)', () => {
  const s = deal({ crew: ['Tomalak Irate Commander', 'Mendak Duplicitous Admiral'], hand: ['Protection of the Tal Shiar'] });
  const tomalak = inPlay(s, 'Tomalak Irate Commander').id;
  const mendak = inPlay(s, 'Mendak Duplicitous Admiral').id;
  const protection = find(s.table.hand, 'Protection of the Tal Shiar').id;

  it('is offered for the non-Intelligence [Rom] personnel only, while a [Rom] Intelligence personnel is at the mission', () => {
    expect(targetsOf(s, 'Protection of the Tal Shiar')).toEqual([tomalak]);
    expect(offersOf(deal({ crew: ['Tomalak Irate Commander'], hand: ['Protection of the Tal Shiar'] }), 'Protection')).toEqual([]);
  });

  it('is attributes +1 and gains all skills, until the end of that dilemma', () => {
    const before = attribute(s, tomalak, 'cunning');
    const used = run(s, { type: 'useAttemptAbility', id: protection, index: 0, targetId: tomalak, gains: [mendak] });
    played(s, used, protection);
    expect(attribute(used, tomalak, 'cunning')).toBe(before + 1);
    expect(skillsGained(used, tomalak)).toEqual(['Exobiology', 'Intelligence', 'Leadership', 'Officer', 'Transporters', 'Treachery']);
    expect((used.table.attempt?.timed ?? []).every((t) => t.untilDilemma === s.table.dilemmaStack[0].id)).toBe(true);
    expect(attribute(resolve(used), tomalak, 'cunning')).toBe(before);
  });
});

describe('The Founder is Wise (#2598)', () => {
  const s = deal({ crew: ['Luaran Cautious Inspector', 'Founder Architect'], hand: ['The Founder is Wise'] });
  const luaran = inPlay(s, 'Luaran Cautious Inspector').id;
  const founder = inPlay(s, 'Founder Architect').id;
  const wise = find(s.table.hand, 'The Founder is Wise').id;

  it('is offered for the Vorta only, while a Founder is present', () => {
    expect(targetsOf(s, 'The Founder is Wise')).toEqual([luaran]);
    expect(offersOf(deal({ crew: ['Luaran Cautious Inspector'], hand: ['The Founder is Wise'] }), 'The Founder is Wise')).toEqual([]);
  });

  it('is attributes +2 and gains all skills of the Founder, until the end of that dilemma', () => {
    const before = attribute(s, luaran, 'strength');
    const used = run(s, { type: 'useAttemptAbility', id: wise, index: 0, targetId: luaran, gains: [founder] });
    played(s, used, wise);
    expect(attribute(used, luaran, 'strength')).toBe(before + 2);
    expect(skillsGained(used, luaran)).toEqual(['Astrometrics', 'Law']);
    expect(attribute(resolve(used), luaran, 'strength')).toBe(before);
  });
});

describe('Ties of Blood and Water (#2598)', () => {
  const s = deal({ crew: ['Kira Nerys The Intendant'], hand: ['Ties of Blood and Water'], discard: ['Yarka Harbinger of the Prophets'] });
  const kira = inPlay(s, 'Kira Nerys The Intendant').id;
  const yarka = find(s.table.discard, 'Yarka Harbinger of the Prophets').id;
  const ties = find(s.table.hand, 'Ties of Blood and Water').id;

  it('is offered for the [Baj] personnel only, and not with no [Baj] personnel in the discard pile', () => {
    expect(targetsOf(s, 'Ties of Blood and Water')).toEqual([kira]);
    expect(offersOf(deal({ crew: ['Kira Nerys The Intendant'], hand: ['Ties of Blood and Water'] }), 'Ties')).toEqual([]);
  });

  it('gains the skills of the printed card, and no attribute, until the end of that dilemma', () => {
    const before = attribute(s, kira, 'integrity');
    const used = run(s, { type: 'useAttemptAbility', id: ties, index: 0, targetId: kira, gains: [yarka] });
    played(s, used, ties);
    expect(skillsGained(used, kira)).toEqual(['Anthropology', 'Archaeology', 'Physics']);
    expect(attribute(used, kira, 'integrity')).toBe(before);
    expect(skillsGained(resolve(used), kira)).toEqual([]);
  });
});

describe('Long-Distance Assistance (#2598)', () => {
  // Moab IV (slot 0) holds a Federation away team; here it is made a headquarters, in the quadrant `quadrant`.
  const atHeadquarters = (s: GameState, quadrant: string): GameState => ({
    ...s,
    table: {
      ...s.table,
      missions: s.table.missions.map((m, i) =>
        i === 0 && m.mission ? { ...m, mission: { ...m.mission, card: { ...m.mission.card!, missiontype: 'h', quadrant } } } : m,
      ),
    },
  });
  const base = deal({ hand: ['Long-Distance Assistance'] });
  const s = atHeadquarters(base, 'd');
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;
  const jessel = find(s.table.missions[0].awayTeam, 'Jessel Housekeeper').id;
  const assistance = find(s.table.hand, 'Long-Distance Assistance').id;

  it('reads the personnel on a headquarters in another quadrant, and not one in the same quadrant', () => {
    expect(optionsOf(s, 'Long-Distance Assistance', seven).map((o) => o.key)).toContain(jessel);
    expect(offersOf(atHeadquarters(base, 'a'), 'Long-Distance Assistance')).toEqual([]);
    expect(offersOf(base, 'Long-Distance Assistance')).toEqual([]);
  });

  it('gains all skills until the end of this mission attempt', () => {
    const used = run(s, { type: 'useAttemptAbility', id: assistance, index: 0, targetId: seven, gains: [jessel] });
    played(s, used, assistance);
    expect(skillsGained(used, seven)).toEqual(['Anthropology', 'Biology', 'Medical']);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBeUndefined();
    expect(skillsGained(resolve(used), seven)).toEqual(['Anthropology', 'Biology', 'Medical']);
  });
});

describe('Dominion Hierarchy (#2598)', () => {
  const crew = ['Luaran Cautious Inspector', 'Founder Architect', "Lamat'Ukan Resourceful Third"];
  const s = deal({ crew, hand: ['Dominion Hierarchy'] });
  const luaran = inPlay(s, 'Luaran Cautious Inspector').id;
  const hierarchy = find(s.table.hand, 'Dominion Hierarchy').id;

  it("is offered to the Vorta only while present with a Changeling and a Jem'Hadar", () => {
    expect(targetsOf(s, 'Dominion Hierarchy')).toEqual([luaran]);
    expect(offersOf(deal({ crew: crew.slice(0, 2), hand: ['Dominion Hierarchy'] }), 'Dominion Hierarchy')).toEqual([]);
    expect(offersOf(deal({ crew: [crew[0], crew[2]], hand: ['Dominion Hierarchy'] }), 'Dominion Hierarchy')).toEqual([]);
  });

  it('is attributes +2 and gains a skill of the choice, until the end of the mission attempt', () => {
    const before = attribute(s, luaran, 'integrity');
    const used = run(s, { type: 'useAttemptAbility', id: hierarchy, index: 0, targetId: luaran, gains: ['Law'] });
    played(s, used, hierarchy);
    expect(attribute(used, luaran, 'integrity')).toBe(before + 2);
    expect(skillsGained(used, luaran)).toEqual(['Law']);
    expect((used.table.attempt?.timed ?? []).every((t) => t.untilDilemma === undefined)).toBe(true);
    const after = resolve(used);
    expect(attribute(after, luaran, 'integrity')).toBe(before + 2);
    expect(skillsGained(after, luaran)).toEqual(['Law']);
  });
});

describe("I'm a Doctor, Not a Bricklayer (#2598)", () => {
  const s = deal({ crew: ['Mark Piper'], hand: ["I'm a Doctor, Not a Bricklayer"] });
  const piper = inPlay(s, 'Mark Piper').id;
  const bricklayer = find(s.table.hand, "I'm a Doctor, Not a Bricklayer").id;

  it('is offered for the [TOS] Medical personnel only, and gives two levels of Geology until the end of that dilemma', () => {
    expect(targetsOf(s, "I'm a Doctor")).toEqual([piper]);
    const used = run(s, { type: 'useAttemptAbility', id: bricklayer, index: 0, targetId: piper, gains: ['Geology'] });
    played(s, used, bricklayer);
    expect(skillsGained(used, piper)).toEqual(['Geology', 'Geology']);
    expect(skillsGained(resolve(used), piper)).toEqual([]);
  });
});

describe('Secret Agenda (#2598)', () => {
  const s = deal({ crew: ['Tomalak Irate Commander'], hand: ['Secret Agenda'] });
  const tomalak = inPlay(s, 'Tomalak Irate Commander').id;
  const agenda = find(s.table.hand, 'Secret Agenda').id;

  it('is offered for the [Rom] Leadership personnel, with no skill a personnel facing the dilemma has', () => {
    expect(targetsOf(s, 'Secret Agenda')).toEqual([tomalak]);
    const keys = optionsOf(s, 'Secret Agenda', tomalak).map((o) => o.key);
    expect(keys).not.toContain('Treachery');
    expect(keys).not.toContain('Diplomacy');
    expect(keys).toContain('Acquisition');
  });

  it('gains the named skill until the end of that dilemma', () => {
    const used = run(s, { type: 'useAttemptAbility', id: agenda, index: 0, targetId: tomalak, gains: ['Acquisition'] });
    played(s, used, agenda);
    expect(skillsGained(used, tomalak)).toEqual(['Acquisition']);
    expect(run(s, { type: 'useAttemptAbility', id: agenda, index: 0, targetId: tomalak, gains: ['Treachery'] })).toBe(s);
  });
});
