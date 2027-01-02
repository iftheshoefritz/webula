import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { shownEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import type { PlayEffectRecord } from '../../../app/decks/practice/game/record/entries';

// Issue #2619 (batch 14 of #2361, part 2; part 1 is #2603): Cryptic Revelation, Symbol of Devotion and You Could Be
// Invaluable. An interrupt's order is used from the hand, and its use plays it (Rulebook v4, 2. Execute Orders, p. 10).
// The interrupts are the real cards; the other cards are invented.

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const interrupt = (id: string, name: string) => card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name });
const person = (id: string, name: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const event = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name });
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 'P', quadrant: 'A' });
const ship = (id: string, name: string, crew: CardInstance[]): CardInstance => ({
  ...card(id, { type: 'ship', name: name.toLowerCase(), originalName: name, affiliation: 'bajoran' }),
  crew,
});

function table(over: Partial<TableState> = {}, awayTeam: CardInstance[] = [], ships: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Invented Planet') : null,
      ships: i === 0 ? ships : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (state: GameState) => availableOrdersOf(state).map((o) => [o.instance.id, o.model.index]);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const stopped = (c: CardInstance): CardInstance => ({ ...c, stopped: true });

// The play requirement row of `title`: the rule check warns on a play without it.
const requirementHolds = (title: string, t: TableState) => {
  const [row] = MODIFIER_ROWS.filter((r) => r.title === title);
  expect(row.changes.play).toBe('forbid');
  return row.condition!.holds(costFactsSource(costFactsOf(t, [])));
};

describe('Cryptic Revelation (#2619): "To play this interrupt, you must command three [Baj] personnel. Order - Examine the top three cards of your deck. Take one card into hand, place one card on the bottom of your deck, and remove one card from the game."', () => {
  const baj = (id: string) => person(id, `Invented Vedek ${id}`, { affiliation: 'bajoran' });
  const deck = [event('d0', 'Invented One'), event('d1', 'Invented Two'), event('d2', 'Invented Three'), event('d3', 'Invented Four')];
  const start = (drawDeck = deck, crew = [baj('b1'), baj('b2'), baj('b3')]) =>
    initialGameState(table({ hand: [interrupt('cr', 'Cryptic Revelation')], drawDeck }, crew));

  it('models the play requirement and the order', () => {
    expect(cardDefinitionOf('Cryptic Revelation')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    expect([
      requirementHolds('Cryptic Revelation', start().table),
      requirementHolds('Cryptic Revelation', start(deck, [baj('b1'), baj('b2'), stopped(baj('b3'))]).table),
    ]).toEqual([true, false]);
    const used = run(start(deck, [baj('b1')]), { type: 'useOrder', id: 'cr', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
  });

  it('takes one, places one on the bottom and removes one from the game, of the top three', () => {
    const s = start();
    expect(offered(s)).toEqual([['cr', 0]]);
    const used = run(s, { type: 'useOrder', id: 'cr', order: 0 });
    // Every examined card must have a place, the take is one, and the bottom and the removal take one card each.
    expect(run(used, { type: 'effectStep', take: [], bottom: ['d1'], removed: ['d2'] })).toBe(used);
    expect(run(used, { type: 'effectStep', take: ['d0'], bottom: ['d1', 'd2'] })).toBe(used);
    expect(run(used, { type: 'effectStep', take: ['d0'], bottom: [], removed: ['d1', 'd2'] })).toBe(used);
    expect(run(used, { type: 'effectStep', take: ['d0', 'd1'], bottom: ['d2'] })).toBe(used);
    const done = run(used, { type: 'effectStep', take: ['d2'], bottom: ['d0'], removed: ['d1'] });
    expect(ids(done.table.hand)).toEqual(['d2']);
    expect(ids(done.table.drawDeck)).toEqual(['d3', 'd0']);
    // The removed card is kept in the discard pile, flagged; the interrupt goes there at the end of its order.
    expect(done.table.discard.map((c) => [c.id, !!c.removedFromGame])).toEqual([
      ['d1', true],
      ['cr', false],
    ]);
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toMatch(/took Invented Three, placed 1 on the bottom, removed Invented Two from the game/);
  });

  it('with two cards takes one and places the other on the bottom, removing none', () => {
    const used = run(start(deck.slice(0, 2)), { type: 'useOrder', id: 'cr', order: 0 });
    expect(run(used, { type: 'effectStep', take: ['d0'], bottom: [], removed: ['d1'] })).toBe(used);
    const done = run(used, { type: 'effectStep', take: ['d0'], bottom: ['d1'] });
    expect([ids(done.table.hand), ids(done.table.drawDeck), done.table.discard.some((c) => c.removedFromGame)]).toEqual([
      ['d0'],
      ['d1'],
      false,
    ]);
  });

  it('with one card takes it', () => {
    const used = run(start(deck.slice(0, 1)), { type: 'useOrder', id: 'cr', order: 0 });
    expect(run(used, { type: 'effectStep', take: [], bottom: ['d0'] })).toBe(used);
    const done = run(used, { type: 'effectStep', take: ['d0'], bottom: [] });
    expect([ids(done.table.hand), ids(done.table.drawDeck)]).toEqual([['d0'], []]);
  });
});

describe('Symbol of Devotion (#2619): "To play this interrupt, you must command a Kai, Prylar, or Vedek. Order - Download a [Baj] personnel, then place the Kai, Prylar, or Vedek you command on the bottom of your deck."', () => {
  const vedek = person('vk', 'Invented Vedek', { affiliation: 'bajoran', keywords: 'Vedek.' });
  const kai = person('ka', 'Invented Kai', { affiliation: 'bajoran', keywords: 'Kai.' });
  const other = person('ot', 'Invented Officer', { affiliation: 'bajoran' });
  const deck = [
    person('fd', 'Invented Federation'),
    person('bj', 'Invented Bajoran', { affiliation: 'bajoran' }),
    event('ev', 'Invented Event'),
  ];
  const start = (crew: CardInstance[] = [vedek, other], shipCrew: CardInstance[] = [kai]) =>
    initialGameState(
      table({ hand: [interrupt('sd', 'Symbol of Devotion')], drawDeck: deck }, crew, [ship('sh', 'Invented Ship', shipCrew)]),
    );

  it('models the play requirement: an unstopped Kai, Prylar or Vedek', () => {
    expect(cardDefinitionOf('Symbol of Devotion')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    expect([
      requirementHolds('Symbol of Devotion', start().table),
      requirementHolds('Symbol of Devotion', start([stopped(vedek), other], []).table),
      requirementHolds('Symbol of Devotion', start([other], []).table),
    ]).toEqual([true, false, false]);
  });

  it('downloads a [Baj] personnel, then places the picked Kai, Prylar or Vedek on the very bottom of the deck', () => {
    const used = run(start(), { type: 'useOrder', id: 'sd', order: 0 });
    expect(run(used, { type: 'effectStep', ids: ['fd'] })).toBe(used);
    const downloaded = run(used, { type: 'effectStep', ids: ['bj'], order: ['ev', 'fd'] });
    expect(ids(downloaded.table.hand)).toEqual(['bj']);
    // Not a personnel without the keyword, not two, not none while one is there.
    expect(run(downloaded, { type: 'effectStep', ids: ['ot'] })).toBe(downloaded);
    expect(run(downloaded, { type: 'effectStep', ids: ['vk', 'ka'] })).toBe(downloaded);
    expect(run(downloaded, { type: 'effectStep', ids: [] })).toBe(downloaded);
    const done = run(downloaded, { type: 'effectStep', ids: ['ka'] });
    expect(ids(done.table.drawDeck)).toEqual(['ev', 'fd', 'ka']);
    expect(ids(done.table.missions[0].ships[0].crew ?? [])).toEqual([]);
    expect(ids(done.table.missions[0].awayTeam)).toEqual(['vk', 'ot']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toMatch(/placed Invented Kai from play on the bottom of the draw deck/);
  });

  it('places a stopped Vedek too: a stopped card is still commanded', () => {
    const s = initialGameState(
      table({ hand: [interrupt('sd', 'Symbol of Devotion')], drawDeck: deck }, [stopped(vedek), { ...kai, id: 'k2' }]),
    );
    const downloaded = run(s, { type: 'useOrder', id: 'sd', order: 0 }, { type: 'effectStep', ids: ['bj'], order: ['ev', 'fd'] });
    const done = run(downloaded, { type: 'effectStep', ids: ['vk'] });
    expect(ids(done.table.drawDeck)).toEqual(['ev', 'fd', 'vk']);
  });
});

describe('You Could Be Invaluable (#2619): "To play this interrupt, you must command two [Fed][Maq] personnel. Order - Reveal the top four cards of your deck and take a non-[Maq] personnel revealed into hand. Place the remaining cards on the bottom of your deck in any order."', () => {
  const maquis = (id: string, row: Record<string, unknown> = {}) => person(id, `Invented Maquis ${id}`, { icons: '[Cmd][Maq]', ...row });
  const deck = [
    maquis('mq'),
    event('ev', 'Invented Event'),
    person('fp', 'Invented Officer', { icons: '[Cmd]' }),
    person('kp', 'Invented Klingon', { affiliation: 'klingon' }),
    event('d4', 'Invented Fifth'),
  ];
  const start = (crew = [maquis('c1'), maquis('c2')], drawDeck = deck) =>
    initialGameState(table({ hand: [interrupt('yc', 'You Could Be Invaluable')], drawDeck }, crew));

  it('models the play requirement: two unstopped [Fed][Maq] personnel', () => {
    expect(cardDefinitionOf('You Could Be Invaluable')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    expect([
      requirementHolds('You Could Be Invaluable', start().table),
      requirementHolds('You Could Be Invaluable', start([maquis('c1'), stopped(maquis('c2'))]).table),
      requirementHolds('You Could Be Invaluable', start([maquis('c1'), maquis('c2', { affiliation: 'non-aligned' })]).table),
    ]).toEqual([true, false, false]);
  });

  it('reveals the top four, refuses a [Maq] personnel and a card that is not a personnel, and orders the rest for the bottom', () => {
    const used = run(start(), { type: 'useOrder', id: 'yc', order: 0 });
    expect(run(used, { type: 'effectStep', take: ['mq'], bottom: ['ev', 'fp', 'kp'] })).toBe(used);
    expect(run(used, { type: 'effectStep', take: ['ev'], bottom: ['mq', 'fp', 'kp'] })).toBe(used);
    // A personnel passes, so one must be taken.
    expect(run(used, { type: 'effectStep', take: [], bottom: ['mq', 'ev', 'fp', 'kp'] })).toBe(used);
    const done = run(used, { type: 'effectStep', take: ['kp'], bottom: ['fp', 'mq', 'ev'] });
    expect(ids(done.table.hand)).toEqual(['kp']);
    expect(ids(done.table.drawDeck)).toEqual(['d4', 'fp', 'mq', 'ev']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toMatch(
      /revealed Invented Maquis mq, Invented Event, Invented Officer and Invented Klingon, took Invented Klingon, placed 3 on the bottom/,
    );
    // The verb is reveal: the event names the four cards.
    const effect = (done.log[0] as { effect?: PlayEffectRecord }).effect;
    expect(shownEventsOf(done.table, effect)).toEqual([
      {
        kind: 'cardsRevealed',
        from: 'drawDeckTop',
        cards: [{ name: 'Invented Maquis mq' }, { name: 'Invented Event' }, { name: 'Invented Officer' }, { name: 'Invented Klingon' }],
      },
    ]);
  });

  it('takes none when no non-[Maq] personnel is revealed', () => {
    const used = run(start(undefined, [maquis('mq'), event('ev', 'Invented Event')]), { type: 'useOrder', id: 'yc', order: 0 });
    const done = run(used, { type: 'effectStep', take: [], bottom: ['ev', 'mq'] });
    expect([ids(done.table.hand), ids(done.table.drawDeck)]).toEqual([[], ['ev', 'mq']]);
  });
});
