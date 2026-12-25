import { CardInstance, initialTableState, MISSION_SLOTS, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { playEffectText } from '../../../app/decks/practice/gameLogText';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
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
