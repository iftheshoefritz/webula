// Issue #2839 (20a of #2779, part of #2758): six cards of the shipped decks on the pieces the engine has. Quantum Drone and
// Mot The Barber lower the draw and the spend of step 2.a; Jupiter Test Experimental Engine and Nimbus III Hostage Crisis
// place the top card of the bot's dilemma pile beneath a mission at the start of the turn; Orb of Time does the same at
// the reveal of a dilemma; Ptol quotes its whole clause on the ability that exists. The cards under test are real rows of
// the card data; every other card is invented.
//
// "2. Draw Dilemmas a. "When . . . about to draw dilemmas" triggers process. b. Opponent draws dilemmas from his or her
// dilemma pile equal to the number announced (plus or minus any modifiers, minimum 0)." (Rulebook v4, Glossary ›
// attempting missions, p. 16). "A dilemma being placed beneath a mission for any reason is being overcome" (Glossary ›
// dilemmas, p. 17).
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const QUANTUM = 'Quantum Drone';
const MOT = 'Mot The Barber';
const JUPITER = 'Jupiter Test Experimental Engine';
const NIMBUS = 'Nimbus III Hostage Crisis';
const ORB = 'Orb of Time';
const PTOL = 'Ptol';

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const real = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: rowOf(name),
  face: 'up',
  ...extra,
});
const invented = (id: string, card: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...card } as CardInstance['card'],
  face: 'up',
  ...extra,
});
// An invented personnel; an affiliation is not an icon (#2739).
const person = (id: string, affiliation = 'Federation') =>
  invented(id, { type: 'personnel', name: `crewman ${id}`, originalName: `Crewman ${id}`, affiliation, species: 'Human' });
const borg = (id: string) => person(id, 'Borg');
const mission = (id: string, name: string, type = 'p') =>
  invented(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: type, quadrant: 'a', points: '30' });
const dilemma = (id: string) =>
  invented(
    id,
    { type: 'dilemma', name: `snare ${id}`, originalName: `Snare ${id}`, dilemmatype: 'p', gametext: 'Stop.' },
    { face: 'down' },
  );
const PILE = ['d1', 'd2', 'd3', 'd4', 'd5'].map(dilemma);
const filler = (id: string) => invented(id, { type: 'event', name: `filler ${id}`, originalName: `Filler ${id}` }, { face: 'down' });

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offerNamed = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name.startsWith(name));
const use = (game: GameState, name: string) => send(game, { type: 'useTrigger', target: offerNamed(game, name)!.target });
const logText = (game: GameState) => game.log.map(logEntryText).join('\n');

describe('the clauses (#2839)', () => {
  it.each([
    [
      QUANTUM,
      'When you begin a mission attempt involving this personnel and nine or more of your [Bor] personnel present, subtract one from the number of dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas.',
    ],
    [
      MOT,
      'When your six personnel present attempt a mission, subtract one from the number of dilemmas your opponent may draw and one from the total cost he or she may spend on dilemmas.',
    ],
    [
      JUPITER,
      "At the start of each of your turns, if this mission is complete, place the top card of the opponent on your left's dilemma pile beneath this mission.",
    ],
    [
      NIMBUS,
      "At the start of each player's turn, if this mission is complete, that player chooses one of their missions and places the top card of their opponent's dilemma pile beneath that mission.",
    ],
    [
      ORB,
      "When your personnel present is facing a dilemma with a cost of 3 or more that does not require a skill, you may destroy this equipment to place the top card of the opponent on your left's dilemma pile beneath this mission.",
    ],
  ])('%s quotes its whole text on one trigger row', (title, text) => {
    const rows = triggerRowsOf(title);
    expect(rows).toHaveLength(1);
    expect(rows[0].text).toBe(text);
    expect(rowOf(title).gametext.toLowerCase()).toBe(text.toLowerCase());
  });

  it('Ptol quotes its whole text on the cost ability that reveals the four and puts them on the bottom', () => {
    const abilities = cardDefinitionOf(PTOL)!.abilities;
    expect(abilities).toHaveLength(1);
    expect(abilities[0].clause).toBe(
      "When you play this personnel, reveal four cards from the top of an opponent's dilemma pile. This personnel is cost -1 for each dual dilemma revealed. Place the revealed cards on the bottom of the owner's dilemma pile in any order.",
    );
    expect(abilities[0].model?.concern).toBe('cost');
  });
});

// Slot 0 a planet mission with the away team `awayTeam`, slot 1 another planet mission.
function attemptTable(awayTeam: CardInstance[], more: Partial<TableState> = {}): TableState {
  const missions = [mission('m0', 'Far Rock'), mission('m1', 'Near Rock')];
  return {
    ...initialTableState,
    dilemmaPile: PILE,
    drawDeck: ['k1', 'k2'].map(filler),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...more,
  };
}
const planetStart = (game: GameState, personnel: number) => send(game, { type: 'startAttempt', missionIndex: 0, personnel, subtract: 0 });
const at2a = { kind: 'aboutToDrawDilemmas', step: 'attempt.aboutToDrawDilemmas', missionIndex: 0 };

describe('Quantum Drone (#2839)', () => {
  const others = (n: number) => Array.from({ length: n }, (_, i) => borg(`b${i}`));

  it('with nine other [Bor] personnel in the attempt, is a mandatory offer at 2.a; its use lowers the draw and the spend', () => {
    const team = [real('quantum', QUANTUM), ...others(9)];
    const started = planetStart(initialGameState(attemptTable(team)), team.length);
    const offer = offerNamed(started, QUANTUM);
    expect(offer?.event).toMatchObject(at2a);
    expect(offer?.row.may).toBeFalsy();
    const before = started.table.attempt!;
    const used = use(started, QUANTUM);
    expect(used.table.attempt).toMatchObject({ draw: before.draw - 1, spend: before.spend - 1 });
  });

  it('is not offered with eight other [Bor] personnel, nor when the nine are not [Bor], nor when he is not attempting', () => {
    const eight = [real('quantum', QUANTUM), ...others(8), person('fed')];
    expect(offerNamed(planetStart(initialGameState(attemptTable(eight)), eight.length), QUANTUM)).toBeUndefined();
    const notBorg = [real('quantum', QUANTUM), ...Array.from({ length: 9 }, (_, i) => person(`f${i}`))];
    expect(offerNamed(planetStart(initialGameState(attemptTable(notBorg)), notBorg.length), QUANTUM)).toBeUndefined();
    // He is at the other mission; the ten [Bor] attempt without him.
    const away = attemptTable(others(10));
    const elsewhere: TableState = {
      ...away,
      missions: away.missions.map((m, i) => (i === 1 ? { ...m, awayTeam: [real('quantum', QUANTUM)] } : m)),
    };
    expect(offerNamed(planetStart(initialGameState(elsewhere), 10), QUANTUM)).toBeUndefined();
  });
});

describe('Mot The Barber (#2839)', () => {
  const team = (n: number) => [real('mot', MOT), ...Array.from({ length: n - 1 }, (_, i) => person(`p${i}`))];

  it('with six personnel attempting, him among them, is a mandatory offer at 2.a; its use lowers the draw and the spend', () => {
    const started = planetStart(initialGameState(attemptTable(team(6))), 6);
    const offer = offerNamed(started, MOT);
    expect(offer?.event).toMatchObject(at2a);
    expect(offer?.row.may).toBeFalsy();
    const before = started.table.attempt!;
    expect(use(started, MOT).table.attempt).toMatchObject({ draw: before.draw - 1, spend: before.spend - 1 });
  });

  it('is not offered with five personnel attempting', () => {
    expect(offerNamed(planetStart(initialGameState(attemptTable(team(5))), 5), MOT)).toBeUndefined();
  });
});

// Slot 0 the mission under test, `completed` or not, slot 1 another planet mission, on turn 2.
function turnTable(title: string, completed: boolean, more: Partial<TableState> = {}): TableState {
  const missions = [real('m-test', title), mission('m1', 'Near Rock')];
  return {
    ...initialTableState,
    turn: 2,
    dilemmaPile: PILE,
    drawDeck: ['k1', 'k2', 'k3'].map(filler),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: [],
      awayTeam: [],
      underMission: [],
      ...(i === 0 && completed ? { completed: true } : {}),
    })),
    ...more,
  };
}
const nextTurn = (game: GameState) => send(game, { type: 'nextTurn' });
const offerOf = (game: GameState) => pendingTriggersOf(game).find((o) => o.target.source === 'm-test');

describe('Jupiter Test Experimental Engine (#2839)', () => {
  it('at the start of the turn, completed, places the top card of the dilemma pile face up beneath itself, with no pick', () => {
    const game = nextTurn(initialGameState(turnTable(JUPITER, true)));
    const offer = offerOf(game);
    expect(offer?.row.may).toBeFalsy();
    const used = send(game, { type: 'useTrigger', target: offer!.target });
    expect(used.table.missions[0].underMission.map((c) => [c.id, c.face])).toEqual([['d1', 'up']]);
    expect(used.table.dilemmaPile.map((c) => c.id)).toEqual(['d2', 'd3', 'd4', 'd5']);
    expect(used.table.missions[1].underMission).toEqual([]);
    expect(logText(used)).toMatch(/Snare d1/);
    expect(offerOf(used)).toBeUndefined();
  });

  it('is not offered when the mission is not complete', () => {
    expect(offerOf(nextTurn(initialGameState(turnTable(JUPITER, false))))).toBeUndefined();
  });
});

describe('Nimbus III Hostage Crisis (#2839)', () => {
  it('at the start of the turn, completed, places the top card of the dilemma pile beneath the mission the player picks', () => {
    const game = nextTurn(initialGameState(turnTable(NIMBUS, true)));
    const offer = offerOf(game);
    expect(offer?.row.may).toBeFalsy();
    const used = send(game, { type: 'useTrigger', target: offer!.target });
    const placed = send(used, { type: 'effectStep', missionIndex: 1 } as GameAction);
    expect(placed.table.missions[1].underMission.map((c) => [c.id, c.face])).toEqual([['d1', 'up']]);
    expect(placed.table.missions[0].underMission).toEqual([]);
    expect(placed.table.dilemmaPile.map((c) => c.id)).toEqual(['d2', 'd3', 'd4', 'd5']);
  });

  it('is not offered when the mission is not complete', () => {
    expect(offerOf(nextTurn(initialGameState(turnTable(NIMBUS, false))))).toBeUndefined();
  });
});

// A bot attempt at the fixture's space mission, Bilana System, with Orb of Time at the end of its crew, that reveals the
// dilemma `revealed`: Small Problems (cost 3, no skill), Conflict of Interests (cost 4, 3 Archaeology) or A Pattern of
// Lies (cost 2, no skill).
const SMALL_PROBLEMS = { title: 'Small Problems', collectorsInfo: '7U013', spend: 6 };
const CONFLICT = { title: 'Conflict of Interests', collectorsInfo: '26V002', spend: 6 };
const PATTERN = { title: 'A Pattern of Lies', collectorsInfo: '10C001', spend: 6 };
const withFlip = (table: TableState): GameState => {
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
const dealOrb = (revealed: { title: string; collectorsInfo: string; spend: number }, atAnotherMission = false): GameState => {
  const { table } = dealRevealFixtureWithDeck(revealed, false, atAnotherMission ? {} : { crew: [rowOf(ORB)] });
  if (!atAnotherMission) return withFlip(table);
  const orb: CardInstance = { id: 'orb', card: rowOf(ORB), face: 'up' };
  return withFlip({ ...table, missions: table.missions.map((m, i) => (i === 0 ? { ...m, awayTeam: [...m.awayTeam, orb] } : m)) });
};
const orbOffer = (s: GameState) => triggerWindowOf(s)?.offers.find((o) => o.name === ORB);

describe('Orb of Time (#2839)', () => {
  it('present with the personnel facing a dilemma of cost 3 or more that requires no skill, is an optional offer', () => {
    const s = dealOrb(SMALL_PROBLEMS);
    const offer = orbOffer(s);
    expect(offer?.event).toMatchObject({ kind: 'dilemmaRevealed' });
    expect(offer?.row.may).toBe(true);
  });

  it('its use destroys it and places the top card of the dilemma pile face up beneath the attempted mission', () => {
    const s = dealOrb(SMALL_PROBLEMS);
    const slot = s.table.attempt!.missionIndex;
    const top = s.table.dilemmaPile[0];
    const under = s.table.missions[slot].underMission.length;
    const orbId = s.table.missions[slot].ships.flatMap((sh) => sh.crew).find((c) => c?.card?.originalName === ORB)!.id;
    // The attempted mission is the one place, so the use needs no pick (#2839, `placeNeedsNoPick`).
    const used = send(s, { type: 'useTrigger', target: orbOffer(s)!.target });
    expect(used.table.discard.map((c) => c.id)).toContain(orbId);
    expect(used.table.missions[slot].underMission).toHaveLength(under + 1);
    expect(used.table.missions[slot].underMission.at(-1)).toMatchObject({ id: top.id, face: 'up' });
    expect(used.table.dilemmaPile.map((c) => c.id)).not.toContain(top.id);
  });

  it('is not offered on a dilemma of cost 2, on one that requires a skill, nor from another mission', () => {
    expect(orbOffer(dealOrb(PATTERN))).toBeUndefined();
    expect(orbOffer(dealOrb(CONFLICT))).toBeUndefined();
    expect(orbOffer(dealOrb(SMALL_PROBLEMS, true))).toBeUndefined();
  });
});
