// Issue #2696 (part of #2656): Flaw in the Plan's order and Holding Cell's naming, the halves of the two cards that need
// no opponent. Flaw in the Plan and Holding Cell are real rows of the card data, and so are Krim and Hoshi Sato, whose
// order and modifier show what a placed personnel loses; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf, pendingPlayEffectOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderCardsOf } from '../../../app/decks/practice/orders';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import {
  findInstanceAnywhere,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf, MODIFIER_ROWS } from '../../../lib/modifiers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const FLAW = 'Flaw in the Plan';
const CELL = 'Holding Cell';
const KRIM = 'Krim Thoughtful Tactician';
const HOSHI = "Hoshi Sato Captain's Woman";

const real = (id: string, name: string, more: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...more };
};
const person = (id: string, row: Record<string, unknown> = {}, more: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'federation',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  } as CardInstance['card'],
  face: 'up',
  ...more,
});
const ship = (id: string, crew: CardInstance[]): CardInstance => ({
  ...person(id, { type: 'ship', affiliation: 'federation' }),
  crew,
});
const mission = (id: string): CardInstance => ({
  ...person(id, { type: 'mission', missiontype: 'P', quadrant: 'A' }),
});
// Not owned: the bot owns it, and the player commands it (#2449).
const notOwned = { owner: 'bot', commander: 'player' } as const;

function table(over: Partial<TableState>, awayTeam: CardInstance[], ships: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0') : null,
      ships: i === 0 ? ships : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}
const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const inPlay = (game: GameState) => [
  ...ids(game.table.missions[0].awayTeam),
  ...game.table.missions[0].ships.flatMap((s) => ids(s.crew ?? [])),
];
const lastLog = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe(`${FLAW} (#2696): "Order - Kill four personnel you own."`, () => {
  const team = [
    person('a1'),
    person('a2', {}, { stopped: true }),
    person('a3'),
    person('nb', {}, notOwned),
    { ...person('eq', { type: 'equipment' }) },
  ];
  const start = (awayTeam = team, crew = [person('c1'), person('c2')]) =>
    initialGameState(table({ hand: [real('fp', FLAW)] }, awayTeam, [ship('sh', crew)]));

  it('quotes its card text: the order modelled, the trigger on an opponent left to #2440', () => {
    const abilities = cardDefinitionOf(FLAW)!.abilities;
    expect(abilities.map((a) => [a.clause, a.model?.concern ?? null])).toEqual([['Order - Kill four personnel you own.', 'order']]);
    const text = String(real('x', FLAW).card.gametext);
    expect(text).toContain('Order - Kill four personnel you own.'.toLowerCase());
    expect(text).toContain('When an opponent plays a personnel'.toLowerCase());
  });

  it('is offered from the hand, with no play requirement', () => {
    expect(availableOrdersOf(start()).map((o) => [o.instance.id, o.model.index])).toContainEqual(['fp', 0]);
    expect(MODIFIER_ROWS.filter((r) => r.title === FLAW)).toEqual([]);
  });

  it('kills exactly four personnel the player owns, a stopped one too, never one they do not own', () => {
    const used = run(start(), { type: 'useOrder', id: 'fp', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('kill');
    // Not three, not five, not one the player does not own, not an equipment, not one twice.
    for (const pick of [
      ['a1', 'a2', 'a3'],
      ['a1', 'a2', 'a3', 'c1', 'c2'],
      ['a1', 'a2', 'a3', 'nb'],
      ['a1', 'a2', 'a3', 'eq'],
      ['a1', 'a2', 'a3', 'a3'],
    ])
      expect(run(used, { type: 'effectStep', ids: pick })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['a2', 'a3', 'c1', 'a1'] });
    expect(inPlay(done).sort()).toEqual(['c2', 'eq', 'nb']);
    expect(ids(done.table.discard)).toEqual(expect.arrayContaining(['a1', 'a2', 'a3', 'c1', 'fp']));
    expect(pendingOrderOf(done)).toBeNull();
    expect(lastLog(done)).toMatch(/killed Invented a2, Invented a3, Invented c1 and Invented a1/);
  });

  it('kills each personnel the player owns when fewer than four', () => {
    const used = run(start([person('a1'), person('nb', {}, notOwned)], [person('c1', {}, { stopped: true })]), {
      type: 'useOrder',
      id: 'fp',
      order: 0,
    });
    expect(run(used, { type: 'effectStep', ids: ['a1'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['c1', 'a1'] });
    expect(inPlay(done)).toEqual(['nb']);
    expect(pendingOrderOf(done)).toBeNull();
  });

  it('kills no one when the player owns no personnel in play', () => {
    const used = run(start([person('nb', {}, notOwned)], []), { type: 'useOrder', id: 'fp', order: 0 });
    expect(run(used, { type: 'effectStep', ids: ['nb'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(inPlay(done)).toEqual(['nb']);
    expect(lastLog(done)).toMatch(/killed no one/);
  });
});

describe(`${CELL} (#2696): "When you play this event, name a personnel, then each player places each copy of that personnel they command on this event (those personnel cannot use abilities)."`, () => {
  const PLAY = 'To play this event, you must command six [DS9] personnel.';
  const NAME =
    'When you play this event, name a personnel, then each player places each copy of that personnel they command on this event (those personnel cannot use abilities).';
  const ds9 = (id: string, more: Partial<CardInstance> = {}) => person(id, { icons: '[DS9]' }, more);
  const six = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].map((id) => ds9(id));
  // Krim (k1) and a stopped copy aboard the ship (k2), Hoshi Sato (hs) with an empty hand once the event is played.
  const start = (awayTeam: CardInstance[] = [...six, real('k1', KRIM), real('hs', HOSHI)]) =>
    initialGameState(
      // A bot game, where Krim's order on the opponent's dilemma pile is offered (#2026); Play and Draw, where the move of
      // the event from the hand into the core plays it.
      table({ hand: [real('hc', CELL)], opponent: 'bot', segment: 'playAndDraw' }, awayTeam, [
        ship('sh', [real('k2', KRIM, { stopped: true })]),
      ]),
    );
  const played = (game = start()) => run(game, { type: 'move', id: 'hc', to: 'core' });
  const integrity = (game: GameState, id: string) =>
    attributeOf(tableReadOf(game.table).view, modifierCardOf(findInstanceAnywhere(game.table, id)!.instance), 'integrity');

  it('quotes its card text: the play requirement and the naming modelled, the interrupt prevent left to #2440', () => {
    const abilities = cardDefinitionOf(CELL)!.abilities;
    expect(abilities.map((a) => [a.clause, a.model?.concern ?? null])).toEqual([
      [PLAY, 'modifier'],
      [NAME, 'play'],
    ]);
    const text = String(real('x', CELL).card.gametext);
    for (const clause of [PLAY, NAME]) expect(text).toContain(clause.toLowerCase());
    expect(text).toContain(
      'When an opponent is about to play an interrupt, prevent that interrupt and place it on this event.'.toLowerCase(),
    );
  });

  it('models the play requirement: six unstopped [DS9] personnel', () => {
    const holds = (awayTeam: CardInstance[]) => {
      const [row] = MODIFIER_ROWS.filter((r) => r.title === CELL);
      expect(row.changes.play).toBe('forbid');
      return row.condition!.holds(costFactsSource(costFactsOf(start(awayTeam).table, [])));
    };
    expect([holds(six), holds([...six.slice(0, 5), ds9('d6', { stopped: true })]), holds(six.slice(0, 5))]).toEqual([true, false, false]);
  });

  it('names a personnel, then places each copy the player commands on the event, a stopped one too', () => {
    const game = played();
    expect(ids(game.table.core)).toEqual(['hc']);
    expect(pendingPlayEffectOf(game)?.stage.lead.kind).toBe('nameCard');
    const named = dispatch(game, { type: 'effectStep', name: 'Krim' });
    expect(pendingPlayEffectOf(named)).toBeNull();
    expect(named.table.core[0].named).toBe('Krim');
    expect(ids(named.table.core[0].placedOn ?? []).sort()).toEqual(['k1', 'k2']);
    expect(inPlay(named)).not.toContain('k1');
    expect(inPlay(named)).not.toContain('k2');
    expect(inPlay(named)).toContain('hs');
    expect(lastLog(named)).toMatch(/placed Krim Thoughtful Tactician and Krim Thoughtful Tactician on this card/);
  });

  it('places none for a title the player commands no copy of', () => {
    const named = dispatch(played(), { type: 'effectStep', name: 'Invented Nobody' });
    expect(pendingPlayEffectOf(named)).toBeNull();
    expect(named.table.core[0].placedOn ?? []).toEqual([]);
    expect(inPlay(named)).toContain('k1');
  });

  it('a placed personnel uses no ability: no order, no trigger, and no modifier', () => {
    const before = played();
    // Krim's order is offered while he is in play.
    expect(orderCardsOf(before.table).some((o) => o.instance.id === 'k1')).toBe(true);
    const krim = dispatch(before, { type: 'effectStep', name: 'Krim' });
    expect(orderCardsOf(krim.table).some((o) => o.instance.id === 'k1' || o.instance.id === 'k2')).toBe(false);
    expect(availableOrdersOf(krim).some((o) => o.instance.id === 'k1' || o.instance.id === 'k2')).toBe(false);
    expect(pendingTriggersOf(krim).some((o) => o.target.source === 'k1' || o.target.source === 'k2')).toBe(false);
    // Hoshi Sato: "While you have no cards in hand, this personnel and each of your Leadership personnel present are
    // attributes +1." Krim, a Leadership personnel, gets it in play; placed on the event, Hoshi gives it no more.
    const withKrim = played(start([...six, real('k1', KRIM), real('hs', HOSHI)]));
    expect(integrity(withKrim, 'k1')).toBe(7);
    const hoshi = dispatch(withKrim, { type: 'effectStep', name: 'Hoshi Sato' });
    expect(ids(hoshi.table.core[0].placedOn ?? [])).toEqual(['hs']);
    expect(integrity(hoshi, 'k1')).toBe(6);
  });
});
