import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { costFactsOf } from '../../../app/decks/practice/costFacts';

// Issue #2603 (batch 14 of #2361, part 1; part 2 is #2619): the interrupts whose Order downloads or takes into hand. An
// interrupt's order is used from the hand, and its use plays it: "You may execute only one order at a time. This
// includes playing interrupts" (Rulebook v4, 2. Execute Orders, p. 10). Download: "you may search your deck for that
// card and put that card into play (or, if stated, into your hand). Then shuffle your deck." (Play and Draw Cards ›
// Important Game Terms, p. 9). The interrupts are the real cards; the other cards are invented.

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
});
const interrupt = (id: string, name: string, keywords = '') =>
  card(id, { type: 'interrupt', name: name.toLowerCase(), originalName: name, keywords });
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
const event = (id: string, name: string, keywords = '') =>
  card(id, { type: 'event', name: name.toLowerCase(), originalName: name, keywords });
const equipment = (id: string, name: string) => card(id, { type: 'equipment', name: name.toLowerCase(), originalName: name });
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 'P', quadrant: 'A' });

function table(over: Partial<TableState> = {}, awayTeam: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission('m0', 'Invented Planet') : null,
      ships: [],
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

describe('A Long Road (#2603): "To play this interrupt, you must command a Navigation personnel. Order - Discard a card from hand to take up to two Pursuit cards from your discard pile into hand."', () => {
  const nav = person('nv', 'Invented Navigator', { skills: 'Navigation' });
  const start = (crew = [nav], hand = [interrupt('lr', 'A Long Road'), interrupt('ps', 'Invented Pursuit', 'Pursuit.')]) =>
    initialGameState(
      table(
        {
          hand,
          discard: [event('p1', 'Invented Chase', 'Pursuit.'), event('ot', 'Invented Other'), event('p2', 'Invented Hunt', 'Pursuit.')],
        },
        crew,
      ),
    );

  it('models the play requirement and the order', () => {
    expect(cardDefinitionOf('A Long Road')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    expect([requirementHolds('A Long Road', start().table), requirementHolds('A Long Road', start([stopped(nav)]).table)]).toEqual([
      true,
      false,
    ]);
    const used = run(start([person('x', 'Invented Other')]), { type: 'useOrder', id: 'lr', order: 0, ids: ['ps'] });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
  });

  it('pays with a card of the hand, never itself, then takes up to two Pursuit cards, the one just discarded among them', () => {
    const s = start();
    expect(offered(s)).toEqual([['lr', 0]]);
    expect(run(s, { type: 'useOrder', id: 'lr', order: 0, ids: ['lr'] })).toBe(s);
    // With no other card in the hand the cost cannot be paid.
    const alone = start([nav], [interrupt('lr', 'A Long Road')]);
    expect(run(alone, { type: 'useOrder', id: 'lr', order: 0, ids: [] })).toBe(alone);
    const used = run(s, { type: 'useOrder', id: 'lr', order: 0, ids: ['ps'] });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(ids(used.table.discard)).toEqual(['p1', 'ot', 'p2', 'ps']);
    // Three Pursuit cards are too many; a non-Pursuit card is refused.
    expect(run(used, { type: 'effectStep', ids: ['p1', 'p2', 'ps'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['ot'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['ps', 'p2'] });
    expect(ids(done.table.hand)).toEqual(expect.arrayContaining(['ps', 'p2']));
    expect(ids(done.table.discard)).toEqual(['p1', 'ot', 'lr']);
    expect(pendingOrderOf(done)).toBeNull();
  });

  it('takes none when the discard pile holds no Pursuit card', () => {
    const s = initialGameState(
      table({ hand: [interrupt('lr', 'A Long Road'), equipment('h1', 'Invented Kit')], discard: [event('ot', 'Invented Other')] }, [nav]),
    );
    const used = run(s, { type: 'useOrder', id: 'lr', order: 0, ids: ['h1'] });
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(done.table.hand).toEqual([]);
    expect(pendingOrderOf(done)).toBeNull();
  });
});

describe('Fresh Tactic (#2603): "To play this interrupt, you must command three Guls. Order - Download a Capture or Punishment card."', () => {
  const gul = (id: string) => person(id, `Invented Gul ${id}`, { affiliation: 'cardassian', keywords: 'Gul.' });
  const deck = [
    event('cp', 'Invented Capture', 'Capture.'),
    event('ot', 'Invented Other'),
    event('pu', 'Invented Punishment', 'Punishment.'),
  ];
  const start = (crew = [gul('g1'), gul('g2'), gul('g3')]) =>
    initialGameState(table({ hand: [interrupt('ft', 'Fresh Tactic')], drawDeck: deck }, crew));

  it('models the play requirement: three unstopped Guls', () => {
    expect(cardDefinitionOf('Fresh Tactic')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    expect([
      requirementHolds('Fresh Tactic', start().table),
      requirementHolds('Fresh Tactic', start([gul('g1'), gul('g2'), stopped(gul('g3'))]).table),
    ]).toEqual([true, false]);
  });

  it('downloads a Capture or Punishment card into the hand, never another card, and shuffles the deck', () => {
    const used = run(start(), { type: 'useOrder', id: 'ft', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(run(used, { type: 'effectStep', ids: ['ot'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['pu'], order: ['ot', 'cp'] });
    expect(ids(done.table.hand)).toEqual(['pu']);
    expect(ids(done.table.drawDeck)).toEqual(['ot', 'cp']);
    expect(ids(done.table.discard)).toEqual(['ft']);
    expect(logEntryText(done.log[0])).toMatch(/^Used Fresh Tactic's order: downloaded Invented Punishment/);
  });
});

describe('Sensor Sweep (#2603): "To play this interrupt, you must command an Astrometrics personnel. Order - Download a Pursuit card."', () => {
  const astro = person('as', 'Invented Astronomer', { skills: 'Astrometrics' });
  const deck = [event('ot', 'Invented Other'), interrupt('pu', 'Invented Pursuit', 'Pursuit.')];
  const start = (crew = [astro]) => initialGameState(table({ hand: [interrupt('ss', 'Sensor Sweep')], drawDeck: deck }, crew));

  it('models the play requirement: an unstopped Astrometrics personnel', () => {
    expect(cardDefinitionOf('Sensor Sweep')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    expect([requirementHolds('Sensor Sweep', start().table), requirementHolds('Sensor Sweep', start([stopped(astro)]).table)]).toEqual([
      true,
      false,
    ]);
  });

  it('downloads a Pursuit card into the hand, never another card', () => {
    const used = run(start(), { type: 'useOrder', id: 'ss', order: 0 });
    expect(run(used, { type: 'effectStep', ids: ['ot'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['pu'], order: ['ot'] });
    expect(ids(done.table.hand)).toEqual(['pu']);
    expect(ids(done.table.discard)).toEqual(['ss']);
  });
});

describe('If Wishes Were Horses (#2603): "Order - Discard a card from hand to download an event, then discard a random card from hand."', () => {
  const deck = [person('pd', 'Invented Person'), event('ev', 'Invented Event'), person('pe', 'Invented Other Person')];
  const start = () =>
    initialGameState(
      table({
        hand: [interrupt('iw', 'If Wishes Were Horses'), equipment('h1', 'Invented Kit'), equipment('h2', 'Invented PADD')],
        drawDeck: deck,
      }),
    );

  it('models the whole order: the discard is the cost', () => {
    const [row] = orderModelsOf('If Wishes Were Horses');
    expect(row.cost).toEqual([{ kind: 'discard', of: { kind: 'fromHand', count: 1, text: 'a card' } }]);
    expect(row.steps.map((s) => s.kind)).toEqual(['download', 'shuffle', 'discard']);
  });

  it('pays with another card, downloads an event, then discards the rolled card of the hand, the event among them', () => {
    const s = start();
    expect(offered(s)).toEqual([['iw', 0]]);
    expect(run(s, { type: 'useOrder', id: 'iw', order: 0, ids: ['iw'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'iw', order: 0, ids: ['h1'] });
    expect(run(used, { type: 'effectStep', ids: ['pd'], order: ['pe', 'ev'], roll: 0 })).toBe(used);
    // The hand after the download: Invented PADD, Invented Event. A roll of 0.9 takes the second.
    const done = run(used, { type: 'effectStep', ids: ['ev'], order: ['pe', 'pd'], roll: 0.9 });
    expect(ids(done.table.hand)).toEqual(['h2']);
    expect(ids(done.table.discard)).toEqual(['h1', 'ev', 'iw']);
    expect(logEntryText(done.log[0])).toMatch(/discarded Invented Event at random from hand/);
  });
});

describe('Allies on the Inside (#2603): "Order - Download a Dissident personnel, then discard cards from hand equal to that personnel\'s cost. Remove this interrupt from the game."', () => {
  const dissident = (id: string, cost: string) => person(id, `Invented Dissident ${id}`, { keywords: 'Dissident.', cost });
  const start = (
    hand: CardInstance[] = [equipment('h1', 'Invented Kit'), equipment('h2', 'Invented PADD'), equipment('h3', 'Invented Tool')],
  ) =>
    initialGameState(
      table({
        hand: [interrupt('ai', 'Allies on the Inside'), ...hand],
        drawDeck: [dissident('d2', '2'), person('ot', 'Invented Other'), dissident('d0', '0')],
      }),
    );

  it('models the whole order, removed from the game', () => {
    const [row] = orderModelsOf('Allies on the Inside');
    expect(row.removeFromGame).toBe(true);
    expect(row.steps.map((s) => s.kind)).toEqual(['download', 'shuffle', 'discard']);
  });

  it('downloads a Dissident personnel, then discards exactly as many cards as its cost, and removes itself from the game', () => {
    const used = run(start(), { type: 'useOrder', id: 'ai', order: 0 });
    expect(run(used, { type: 'effectStep', ids: ['ot'] })).toBe(used);
    const downloaded = run(used, { type: 'effectStep', ids: ['d2'], order: ['ot', 'd0'] });
    expect(pendingOrderOf(downloaded)?.stage.lead.kind).toBe('discard');
    // Cost 2: one card or three are refused; the downloaded personnel may be one of the two.
    expect(run(downloaded, { type: 'effectStep', ids: ['h1'] })).toBe(downloaded);
    expect(run(downloaded, { type: 'effectStep', ids: ['h1', 'h2', 'h3'] })).toBe(downloaded);
    const done = run(downloaded, { type: 'effectStep', ids: ['d2', 'h3'] });
    expect(ids(done.table.hand)).toEqual(['h1', 'h2']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.discard.find((c) => c.id === 'ai')?.removedFromGame).toBe(true);
  });

  it('discards the whole hand when it holds fewer, and none for a personnel of cost 0', () => {
    const short = run(
      start([]),
      { type: 'useOrder', id: 'ai' as string, order: 0 },
      { type: 'effectStep', ids: ['d2'], order: ['ot', 'd0'] },
    );
    // The hand holds only the downloaded personnel: it is the whole hand.
    expect(run(short, { type: 'effectStep', ids: [] })).toBe(short);
    expect(ids(run(short, { type: 'effectStep', ids: ['d2'] }).table.hand)).toEqual([]);
    const free = run(start(), { type: 'useOrder', id: 'ai', order: 0 }, { type: 'effectStep', ids: ['d0'], order: ['d2', 'ot'] });
    const done = run(free, { type: 'effectStep', ids: [] });
    expect(ids(done.table.hand)).toEqual(['h1', 'h2', 'h3', 'd0']);
    expect(pendingOrderOf(done)).toBeNull();
  });
});

describe('One-Upsmanship (#2603): "Order - Download a personnel or event, then shuffle that card and each copy of that card your opponents command into their owners\' decks."', () => {
  const start = () =>
    initialGameState(
      table({
        hand: [interrupt('ou', 'One-Upsmanship')],
        drawDeck: [equipment('eq', 'Invented Kit'), person('pd', 'Invented Person'), event('ev', 'Invented Event')],
      }),
    );

  it('downloads a personnel or event, never another card, and shuffles that card back into the draw deck', () => {
    const used = run(start(), { type: 'useOrder', id: 'ou', order: 0 });
    expect(run(used, { type: 'effectStep', ids: ['eq'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['pd'], order: ['pd', 'ev', 'eq'] });
    expect(done.table.hand).toEqual([]);
    expect(ids(done.table.drawDeck)).toEqual(['pd', 'ev', 'eq']);
    expect(ids(done.table.discard)).toEqual(['ou']);
    expect(logEntryText(done.log[0])).toBe(
      "Used One-Upsmanship's order: downloaded Invented Person, placed it back into the draw deck, shuffled the draw deck, discarded One-Upsmanship",
    );
  });
});
