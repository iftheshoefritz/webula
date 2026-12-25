import { CardInstance, initialTableState, MISSION_SLOTS, tableReducer, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { playEffectText } from '../../../app/decks/practice/gameLogText';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { costCandidates } from '../../../app/decks/practice/orders';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #3090 (part 2 of #2781): the effects an optional play cost buys on the dilemma pile and on named personnel,
// "You may play this personnel at cost +N to …". The titles and their texts are real; every other card is invented.

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    cost: '1',
    originalName: `Invented ${id}`,
    name: `invented ${id}`,
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const dilemma = (id: string, cost: string, gametext = 'Randomly select a personnel to be stopped.'): CardInstance =>
  card(id, { type: 'dilemma', cost, gametext, dilemmatype: 'Planet' }, { face: 'down' });
const NOEL = 'Helen Noel Enterprise Psychiatrist';
const SPOCK = 'Spock Science Officer';
const FINNEY = 'Benjamin Finney Bitter Records Officer';
const RAND = "Janice Rand Captain's Yeoman";
const PIERCE = 'Jeffrey Pierce On The Edge';

const table = (name: string, extra: Partial<TableState> = {}, awayTeam: CardInstance[] = []): TableState => ({
  ...initialTableState,
  hand: [
    card('p', {
      type: 'personnel',
      originalName: name,
      name: name.toLowerCase(),
      affiliation: 'Starfleet',
      icons: '[Stf][TOS]',
      skills: 'Law Officer',
      unique: 'y',
    }),
  ],
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
    mission: card(`m${i}`, { type: 'mission', missiontype: i === 4 ? 'h' : 'p' }),
    ships: [],
    awayTeam: i === 0 ? awayTeam : [],
    underMission: [],
  })),
  ...extra,
});
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const played = (t: TableState) =>
  send(initialGameState(t), { type: 'move', id: 'p', to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
const COST: Record<string, number> = { [NOEL]: 5, [SPOCK]: 3, [FINNEY]: 3, [RAND]: 3, [PIERCE]: 2 };
const bought = (t: TableState, name: string): GameState =>
  send(played(t), { type: 'correctCharge', target: { entry: 0, move: 0, card: 0 }, cost: COST[name], source: name });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const textOf = (game: GameState) => game.log.flatMap((e) => (e.kind === 'playEffect' ? [playEffectText(e.effect)] : [])).join('; ');

describe('an effect an optional play cost buys (#3090)', () => {
  it.each([NOEL])('%s has it only while the cost choice is taken', (name) => {
    expect(cardDefinitionOf(name)!.abilities.map((a) => a.model?.concern)).toEqual(['cost', 'play']);
    const t = table(name, { opponent: 'bot', dilemmaPile: [dilemma('d1', '1')] });
    expect(pendingPlayEffectOf(played(t))).toBeNull();
    expect(pendingPlayEffectOf(bought(t, name))?.id).toBe('p');
  });

  it('Helen Noel removes each of the top four dilemmas with a cost of 1 or more that requires no skill', () => {
    const dilemmaPile = [
      dilemma('free', '0'),
      dilemma('plain', '2'),
      dilemma('skill', '3', 'Unless you have Diplomacy and Law, randomly select a personnel to be killed.'),
      dilemma('one', '1'),
      dilemma('fifth', '4'),
    ];
    const game = bought(table(NOEL, { opponent: 'bot', dilemmaPile }), NOEL);
    const done = send(game, { type: 'effectStep' });
    expect(pendingPlayEffectOf(done)).toBeNull();
    expect(ids(done.table.dilemmaPile)).toEqual(['free', 'skill', 'fifth']);
    expect(ids(done.table.discard.filter((c) => c.removedFromGame))).toEqual(['plain', 'one']);
    expect(textOf(done)).toContain('removed');
  });

  it('Helen Noel has no effect outside a bot game', () => {
    const t = table(NOEL, { dilemmaPile: [dilemma('d1', '1')] });
    expect(pendingPlayEffectOf(bought(t, NOEL))).toBeNull();
  });
});

describe('Spock Science Officer (#3090)', () => {
  const pile = () => ['d1', 'd2', 'd3', 'd4', 'd5'].map((id) => dilemma(id, '2'));
  const game = () => bought(table(SPOCK, { opponent: 'bot', dilemmaPile: pile() }), SPOCK);

  it('has its effect only while the cost choice is taken', () => {
    expect(cardDefinitionOf(SPOCK)!.abilities.map((a) => a.model?.concern)).toEqual(['cost', 'play']);
    expect(pendingPlayEffectOf(played(table(SPOCK, { opponent: 'bot', dilemmaPile: pile() })))).toBeNull();
    expect(pendingPlayEffectOf(game())?.id).toBe('p');
  });

  it('examines the top four dilemmas, removes the one picked, and leaves the others in the same order', () => {
    const examined = send(game(), { type: 'effectStep' });
    expect(pendingPlayEffectOf(examined)?.stage.lead).toMatchObject({ kind: 'removeFromGame' });
    // Only one of the top four.
    expect(send(examined, { type: 'effectStep', ids: ['d5'] })).toBe(examined);
    const done = send(examined, { type: 'effectStep', ids: ['d3'] });
    expect(pendingPlayEffectOf(done)).toBeNull();
    expect(ids(done.table.dilemmaPile)).toEqual(['d1', 'd2', 'd4', 'd5']);
    expect(ids(done.table.discard.filter((c) => c.removedFromGame))).toEqual(['d3']);
    // The log names the removed dilemma alone.
    const text = textOf(done);
    expect(text).toContain('Invented d3');
    expect(text).not.toMatch(/Invented d[1245]/);
  });
});

describe('Benjamin Finney Bitter Records Officer (#3090)', () => {
  const person = (id: string, skills: string, type = 'personnel') => card(id, { type, skills });
  const start = (): TableState => {
    const t = table(FINNEY, { drawDeck: [person('deck', 'Law')] });
    return {
      ...t,
      hand: [...t.hand, person('law', 'Law Medical'), person('med', 'Medical'), person('ship', 'Law', 'ship'), person('law2', '2 Law')],
    };
  };

  it('has its effect only while the cost choice is taken', () => {
    expect(cardDefinitionOf(FINNEY)!.abilities.map((a) => a.model?.concern)).toEqual(['cost', 'play']);
    expect(pendingPlayEffectOf(played(start()))).toBeNull();
    expect(pendingPlayEffectOf(bought(start(), FINNEY))?.stage.lead).toMatchObject({ kind: 'chooseValue' });
  });

  it('names a skill, reveals the hand, and puts each personnel with that skill on top of the draw deck', () => {
    const game = bought(start(), FINNEY);
    expect(send(game, { type: 'effectStep', skill: 'No skill' })).toBe(game);
    const named = send(game, { type: 'effectStep', skill: 'Law' });
    expect(pendingPlayEffectOf(named)?.stage.lead).toMatchObject({ kind: 'reveal' });
    const done = send(named, { type: 'effectStep' });
    expect(pendingPlayEffectOf(done)).toBeNull();
    expect(ids(done.table.hand)).toEqual(['med', 'ship']);
    expect(ids(done.table.drawDeck).slice(0, 2).sort()).toEqual(['law', 'law2']);
    expect(ids(done.table.drawDeck)[2]).toBe('deck');
    expect(textOf(done)).toContain('on the top of the draw deck');
    expect(textOf(done)).toContain('Invented med');
  });

  it('puts no card on the deck when no revealed personnel has the skill', () => {
    const named = send(bought(start(), FINNEY), { type: 'effectStep', skill: 'Honor' });
    const done = send(named, { type: 'effectStep' });
    expect(pendingPlayEffectOf(done)).toBeNull();
    expect(ids(done.table.drawDeck)).toEqual(['deck']);
    expect(textOf(done)).toContain('put no card on the top of the draw deck');
  });
});

describe('Janice Rand and Jeffrey Pierce (#3090)', () => {
  const mate = (id: string, row: Record<string, unknown> = {}, extra: Partial<CardInstance> = {}) =>
    card(id, { type: 'personnel', affiliation: 'Starfleet', icons: '[TOS]', unique: 'y', skills: 'Law', ...row }, extra);
  const marks = (game: GameState) => game.table.turnTimed ?? [];

  it.each([RAND, PIERCE])('%s has its effect only while the cost choice is taken', (name) => {
    expect(cardDefinitionOf(name)!.abilities.map((a) => a.model?.concern)).toEqual(['cost', 'play']);
    expect(pendingPlayEffectOf(played(table(name)))).toBeNull();
    expect(pendingPlayEffectOf(bought(table(name), name))?.stage.lead).toMatchObject({ kind: 'forbid' });
  });

  it('Janice Rand marks one unique [TOS] personnel the player commands, not to be stopped or killed by dilemmas this turn', () => {
    const team = [mate('kirk'), mate('common', { unique: 'n' }), mate('tng', { icons: '[TNG]' }), mate('tired', {}, { stopped: true })];
    const game = bought(table(RAND, {}, team), RAND);
    for (const pick of [[], ['common'], ['tng'], ['tired'], ['kirk', 'p']])
      expect(send(game, { type: 'effectStep', ids: pick })).toBe(game);
    const done = send(game, { type: 'effectStep', ids: ['kirk'] });
    expect(pendingPlayEffectOf(done)).toBeNull();
    expect(marks(done)).toEqual([
      expect.objectContaining({ targetId: 'kirk', cannotBeStoppedByDilemmas: true, cannotBeKilledByDilemmas: true }),
    ]);
    expect(marks(done)[0].cannotBeStopped).toBeUndefined();
    expect(textOf(done)).toContain('Invented kirk cannot be killed or stopped by dilemmas until the end of the turn');
  });

  it('Jeffrey Pierce chooses a [SF] personnel present, himself too, and no failed attempt stops that one', () => {
    const team = [mate('archer'), mate('fed', { affiliation: 'Federation' })];
    const start = table(PIERCE, {}, team);
    const elsewhere = { ...start, missions: start.missions.map((m, i) => (i === 1 ? { ...m, awayTeam: [mate('far')] } : m)) };
    const game = bought(elsewhere, PIERCE);
    for (const pick of [[], ['fed'], ['far']]) expect(send(game, { type: 'effectStep', ids: pick })).toBe(game);
    expect(ids(send(game, { type: 'effectStep', ids: ['p'] }).table.missions[0].awayTeam)).toContain('p');
    const done = send(game, { type: 'effectStep', ids: ['archer'] });
    expect(marks(done)).toEqual([expect.objectContaining({ targetId: 'archer', cannotBeStoppedByDilemmas: true, cannotBeStopped: true })]);
    expect(textOf(done)).toContain('Invented archer cannot be stopped until the end of the turn');
    const attempting = tableReducer(done.table, { type: 'startAttempt', missionIndex: 0, draw: 0, spend: 0 } as never);
    expect(attempting.attempt).toBeDefined();
    const failed = tableReducer(attempting, { type: 'endAttempt' });
    expect(failed.missions[0].awayTeam.map((c) => [c.id, !!c.stopped]).sort()).toEqual([
      ['archer', false],
      ['fed', true],
      ['p', true],
    ]);
  });

  it('a personnel that cannot be stopped pays no cost that stops it', () => {
    const step = { kind: 'stop', of: { kind: 'yourPersonnel', test: [{ types: ['personnel'] }], text: 'a personnel', count: 1 } } as never;
    const done = send(bought(table(PIERCE, {}, [mate('archer')]), PIERCE), { type: 'effectStep', ids: ['archer'] });
    expect(ids(costCandidates(done.table, step, 'x'))).toEqual(['p']);
  });
});
