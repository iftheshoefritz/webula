import { CardInstance, initialTableState, MISSION_SLOTS, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { playEffectText } from '../../../app/decks/practice/gameLogText';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { downloadTakes, playModelOf } from '../../../lib/playModels';
import { instructionOf } from '../../../lib/effectSteps';
import { cardDefinitionOf } from '../../../lib/cards';

// Issue #3089 (part 1 of #2781): the effects an optional play cost buys, "You may play this personnel at cost +N to …".
// The titles and their texts are real; every other card is invented.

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
const deck = (ids: string[], row: Record<string, unknown> = { type: 'event' }) => ids.map((id) => card(id, row, { face: 'down' }));
const KIRK = 'James T. Kirk Dubious Duplicate';
const CAPTAIN = 'James T. Kirk Highly-Decorated Captain';
const AREEL = 'Areel Shaw';
const SULU = 'Hikaru Sulu Senior Helmsman';
const SPOCK = 'Spock Flirting with Danger';

const table = (name: string, extra: Partial<TableState> = {}, awayTeam: CardInstance[] = []): TableState => ({
  ...initialTableState,
  hand: [
    card('p', {
      type: 'personnel',
      originalName: name,
      name: name.toLowerCase(),
      affiliation: 'federation',
      icons: '[Cmd][TOS]',
      skills: 'Law Officer',
    }),
  ],
  drawDeck: deck(['a', 'b', 'c', 'd', 'e', 'f']),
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
const COST: Record<string, number> = { [KIRK]: 4, [CAPTAIN]: 4, [AREEL]: 3, [SULU]: 2, [SPOCK]: 2 };
const bought = (t: TableState, name: string): GameState =>
  send(played(t), { type: 'correctCharge', target: { entry: 0, move: 0, card: 0 }, cost: COST[name], source: name });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
// After the correction of the charge the effect is an entry of its own.
const textOf = (game: GameState) => game.log.flatMap((e) => (e.kind === 'playEffect' ? [playEffectText(e.effect)] : [])).join('; ');

describe('an effect an optional play cost buys (#3089)', () => {
  it.each([KIRK, CAPTAIN, AREEL, SULU, SPOCK])('%s has it only while the cost choice is taken', (name) => {
    expect(cardDefinitionOf(name)!.abilities.map((a) => a.model?.concern)).toEqual(['cost', 'play']);
    const plain = played(table(name));
    expect(pendingPlayEffectOf(plain)).toBeNull();
    const paid = bought(table(name), name);
    expect(pendingPlayEffectOf(paid)?.id).toBe('p');
  });

  it('the two Kirks download two cards of their tests', () => {
    const cards: [string, Record<string, unknown>][] = [
      ['android', { type: 'personnel', species: 'Android' }],
      ['equipment', { type: 'equipment', keywords: 'Hand Weapon.' }],
      ['artifact', { type: 'equipment', keywords: 'Artifact.' }],
      ['infiltration', { type: 'event', keywords: 'Infiltration.' }],
      ['punishment', { type: 'event', keywords: 'Punishment.' }],
      ['tos', { type: 'ship', icons: '[TOS]' }],
      ['assault', { type: 'event', keywords: 'Assault.' }],
      ['maneuver', { type: 'event', keywords: 'Maneuver.' }],
      ['pursuit', { type: 'interrupt', keywords: 'Pursuit.' }],
      ['temporal', { type: 'event', keywords: 'Temporal.' }],
      ['plain', { type: 'event' }],
    ];
    const taken = (name: string) => {
      const of = instructionOf(playModelOf(name)!.steps, 'download')!.of;
      return cards.filter(([, row]) => of.kind === 'test' && downloadTakes(of, row)).map(([id]) => id);
    };
    expect(taken(KIRK)).toEqual(['android', 'equipment', 'infiltration', 'punishment']);
    expect(taken(CAPTAIN)).toEqual(['tos', 'assault', 'maneuver', 'pursuit', 'temporal']);

    const drawDeck = cards.map(([id, row]) => card(id, row, { face: 'down' }));
    const done = send(bought(table(KIRK, { drawDeck }), KIRK), { type: 'effectStep', ids: ['android', 'punishment'] });
    expect(ids(done.table.hand)).toEqual(['android', 'punishment']);
    expect(pendingPlayEffectOf(done)).toBeNull();
  });

  it('Areel Shaw examines one card for each [TOS] Honor or Officer personnel, takes one and shuffles the rest in', () => {
    const team = [
      card('honor', { type: 'personnel', icons: '[TOS]', skills: 'Honor' }),
      card('both', { type: 'personnel', icons: '[TOS]', skills: 'Honor Officer' }),
      card('other', { type: 'personnel', icons: '[TNG]', skills: 'Officer' }),
      card('stopped', { type: 'personnel', icons: '[TOS]', skills: 'Officer' }, { stopped: true }),
    ];
    // Honor, both and she herself: three.
    const game = bought(table(AREEL, {}, team), AREEL);
    expect(send(game, { type: 'effectStep', take: ['d'], top: ['a', 'b', 'c'] })).toBe(game);
    expect(send(game, { type: 'effectStep', take: [], top: ['a', 'b', 'c'] })).toBe(game);
    const done = send(game, { type: 'effectStep', take: ['b'], top: ['a', 'c'] });
    expect(ids(done.table.hand)).toEqual(['b']);
    expect(ids(done.table.drawDeck).sort()).toEqual(['a', 'c', 'd', 'e', 'f']);
    expect(textOf(done)).toContain('examined 3 cards, took Invented b into hand, shuffled the draw deck');
    expect(pendingPlayEffectOf(done)).toBeNull();
  });

  it('Hikaru Sulu puts the top two and the bottom two cards on top in the order given', () => {
    const done = send(bought(table(SULU), SULU), { type: 'effectStep', take: [], top: ['f', 'a', 'e', 'b'], bottom: [] });
    expect(ids(done.table.drawDeck)).toEqual(['f', 'a', 'e', 'b', 'c', 'd']);
    expect(textOf(done)).toBe('examined 4 cards of the top and the bottom of the draw deck, put 4 on top');
    const short = bought(table(SULU, { drawDeck: deck(['a', 'b', 'c']) }), SULU);
    const three = send(short, { type: 'effectStep', take: [], top: ['c', 'b', 'a'], bottom: [] });
    expect(ids(three.table.drawDeck)).toEqual(['c', 'b', 'a']);
  });

  it('Spock reveals the hand, shuffles a non-ship card of it into the deck and draws a card', () => {
    const t = table(SPOCK);
    const hand = [...t.hand, card('ship', { type: 'ship' }), card('event', { type: 'event' })];
    const revealed = send(bought({ ...t, hand }, SPOCK), { type: 'effectStep' });
    expect(textOf(revealed)).toContain('revealed');
    expect(send(revealed, { type: 'effectStep', ids: ['ship'] })).toBe(revealed);
    const done = send(revealed, { type: 'effectStep', ids: ['event'] });
    expect(textOf(done)).toContain('put 1 card on the top of the draw deck, shuffled the draw deck, drew 1 card');
    expect(done.table.hand).toHaveLength(2);
    expect([...ids(done.table.hand), ...ids(done.table.drawDeck)].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'event', 'f', 'ship']);
    expect(pendingPlayEffectOf(done)).toBeNull();
  });
});
