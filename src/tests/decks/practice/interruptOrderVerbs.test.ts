import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { commandedCardsOf } from '../../../app/decks/practice/game/select';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardDefinitionOf } from '../../../lib/cards';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import { CARD_DEFINITIONS } from '../../../lib/cards';
import { downloadMayTakeNone } from '../../../lib/effectSteps';

// Issue #2403 (batch 7 of #2361): the interrupts whose Order downloads, draws, destroys an event or shuffles one into
// its owner's deck. An interrupt's order is used from the hand, and its use plays it: "You may execute only one order at
// a time. This includes playing interrupts" (Rulebook v4, 2. Execute Orders, p. 10). Download: "you may search your deck
// for that card and put that card into play (or, if stated, into your hand). Then shuffle your deck." (Play and Draw
// Cards › Important Game Terms, p. 9). The interrupts are the real cards; the other cards are invented.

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
const equipment = (id: string, name: string, keywords = '') =>
  card(id, { type: 'equipment', name: name.toLowerCase(), originalName: name, keywords });
const event = (id: string, name: string, keywords = '') =>
  card(id, { type: 'event', name: name.toLowerCase(), originalName: name, keywords });
const mission = (id: string, name: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype: 'P', quadrant: 'A' });
const ship = (id: string, name: string, crew: CardInstance[]): CardInstance => ({
  ...card(id, { type: 'ship', name: name.toLowerCase(), originalName: name }),
  crew,
});

function table(over: Partial<TableState> = {}, slots: Partial<TableState['missions'][number]>[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: null,
      ships: [],
      awayTeam: [],
      underMission: [],
      ...(slots[i] ?? {}),
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (state: GameState) => availableOrdersOf(state).map((o) => [o.instance.id, o.model.index]);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);

describe('Coordinated Attack (#2403): "To play this interrupt, you must command three [Kli] Officer personnel. Order - Download an Assault or Maneuver card."', () => {
  const kli = (id: string, skills = 'Officer') => person(id, `Invented Klingon ${id}`, { affiliation: 'klingon', icons: '[Kli]', skills });
  const deck = [
    event('ev', 'Invented Assault', 'Assault.'),
    event('ot', 'Invented Other Event'),
    event('mv', 'Invented Maneuver', 'Maneuver.'),
  ];
  const start = (crew = [kli('k1'), kli('k2'), kli('k3')]) =>
    initialGameState(
      table({ hand: [interrupt('ca', 'Coordinated Attack')], drawDeck: deck }, [
        { mission: mission('m0', 'Invented Planet'), awayTeam: crew },
      ]),
    );

  it('models the play requirement and the order', () => {
    expect(cardDefinitionOf('Coordinated Attack')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order']);
    const [row] = MODIFIER_ROWS.filter((r) => r.title === 'Coordinated Attack');
    expect(row.changes.play).toBe('forbid');
    const holds = (t: TableState) => row.condition!.holds(costFactsSource(costFactsOf(t, [])));
    // Three [Kli] personnel with Officer; a [Kli] personnel with no Officer does not count.
    expect([holds(start().table), holds(start([kli('k1'), kli('k2'), kli('k3', 'Medical')]).table)]).toEqual([true, false]);
  });

  it('downloads an Assault or Maneuver card into the hand, never another card, and shuffles the deck', () => {
    const s = start();
    expect(offered(s)).toEqual([['ca', 0]]);
    const used = run(s, { type: 'useOrder', id: 'ca', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('download');
    // In the resolving zone while its order runs (#2595).
    expect(ids(used.table.resolving)).toEqual(['ca']);
    expect(run(used, { type: 'effectStep', ids: ['ot'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['mv'], order: ['ot', 'ev'] });
    expect(ids(done.table.hand)).toEqual(['mv']);
    expect(ids(done.table.drawDeck)).toEqual(['ot', 'ev']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toMatch(/^Used Coordinated Attack's order: downloaded Invented Maneuver/);
  });

  it('shows the play requirement as not met with two [Kli] Officers', () => {
    const used = run(start([kli('k1'), kli('k2')]), { type: 'useOrder', id: 'ca', order: 0 });
    expect(pendingOrderOf(used)?.condition?.status).toBe('notMet');
  });
});

describe('Fajo\'s Menagerie (#2403): "Order - Download an equipment card, then draw a card for each non-Hand Weapon equipment you command."', () => {
  const deck = [
    person('d1', 'Invented One'),
    equipment('eq', 'Invented Kit'),
    person('d2', 'Invented Two'),
    person('d3', 'Invented Three'),
    person('d4', 'Invented Four'),
  ];
  const start = () =>
    initialGameState(
      table({ hand: [interrupt('fm', "Fajo's Menagerie")], drawDeck: deck }, [
        {
          mission: mission('m0', 'Invented Planet'),
          // A non-Hand Weapon equipment and a Hand Weapon in the away team, a non-Hand Weapon equipment aboard a ship.
          awayTeam: [
            person('p1', 'Invented Holder'),
            equipment('a1', 'Invented Tricorder'),
            equipment('hw', 'Invented Phaser', 'Hand Weapon.'),
          ],
          ships: [ship('sh', 'Invented Ship', [person('p2', 'Invented Crew'), equipment('a2', 'Invented PADD')])],
        },
      ]),
    );

  it('models the whole order, the draw a count of the cards the player commands', () => {
    const [row] = orderModelsOf("Fajo's Menagerie");
    expect(row.text).toBe('Download an equipment card, then draw a card for each non-Hand Weapon equipment you command.');
    expect(row.steps.map((s) => s.kind)).toEqual(['download', 'shuffle', 'draw']);
  });

  it('reads the cards the player commands: the away teams, the ships and crews, the core, never a stopped card', () => {
    const t = start().table;
    expect(ids(commandedCardsOf(t))).toEqual(['p1', 'a1', 'hw', 'sh', 'p2', 'a2']);
    const stopped = {
      ...t,
      missions: t.missions.map((m, i) =>
        i === 0 ? { ...m, awayTeam: m.awayTeam.map((c) => (c.id === 'p1' ? { ...c, stopped: true } : c)) } : m,
      ),
    };
    expect(ids(commandedCardsOf(stopped))).toEqual(['a1', 'hw', 'sh', 'p2', 'a2']);
  });

  it('downloads an equipment, then draws one card for each non-Hand Weapon equipment in play, not the downloaded one', () => {
    const s = start();
    const used = run(s, { type: 'useOrder', id: 'fm', order: 0 });
    // In the resolving zone while its order runs (#2595).
    expect(ids(used.table.resolving)).toEqual(['fm']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('download');
    expect(run(used, { type: 'effectStep', ids: ['d1'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['eq'], order: ['d1', 'd2', 'd3', 'd4'] });
    // Two in play: two cards. The downloaded Invented Kit is in the hand, so the player does not command it ("You do not
    // command cards which are in your … hand", Play and Draw Cards › Important Game Terms, p. 9); the Hand Weapon does
    // not count either.
    expect(ids(done.table.hand)).toEqual(['eq', 'd1', 'd2']);
    expect(ids(done.table.drawDeck)).toEqual(['d3', 'd4']);
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toMatch(/drew 2 cards/);
    expect(run(done, { type: 'undo' }).table).toBe(s.table);
  });

  it('draws only for the equipment in play when the player downloads none: "Download none" still draws', () => {
    const used = run(start(), { type: 'useOrder', id: 'fm', order: 0 });
    expect(downloadMayTakeNone(pendingOrderOf(used)!.stage)).toBe(true);
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(done.table.hand).toHaveLength(2);
    expect(pendingOrderOf(done)).toBeNull();
    expect(logEntryText(done.log[0])).toMatch(/downloaded no card/);
  });

  it('keeps a download with nothing after it but its shuffle skipped whole on no card', () => {
    expect(
      downloadMayTakeNone({ lead: orderModelsOf('Coordinated Attack')[0].steps[0], steps: orderModelsOf('Coordinated Attack')[0].steps }),
    ).toBe(false);
  });
});

describe('Grav-Plating Trap (#2403): "Order - Destroy one of your non-Hand Weapon equipment to destroy an event."', () => {
  const start = (
    awayTeam = [person('p1', 'Invented Holder'), equipment('a1', 'Invented Tricorder'), equipment('hw', 'Invented Phaser', 'Hand Weapon.')],
  ) =>
    initialGameState(
      table({ hand: [interrupt('gp', 'Grav-Plating Trap')], core: [event('ce', 'Invented Core Event')] }, [
        { mission: mission('m0', 'Invented Planet'), awayTeam },
      ]),
    );

  it('models only the Order clause: the "when an event or interrupt is played" clause waits for a prevent of a play', () => {
    expect(cardDefinitionOf('Grav-Plating Trap')?.abilities).toHaveLength(1);
    expect(orderModelsOf('Grav-Plating Trap')[0].text).toBe('Destroy one of your non-Hand Weapon equipment to destroy an event.');
  });

  it('destroys a non-Hand Weapon equipment as its cost, never a Hand Weapon or a personnel, then an event', () => {
    const s = start();
    expect(run(s, { type: 'useOrder', id: 'gp', order: 0, ids: ['hw'] })).toBe(s);
    expect(run(s, { type: 'useOrder', id: 'gp', order: 0, ids: ['p1'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'gp', order: 0, ids: ['a1'] });
    expect(ids(used.table.missions[0].awayTeam)).toEqual(['p1', 'hw']);
    expect(ids(used.table.discard)).toEqual(['a1']);
    // In the resolving zone while its order runs (#2595).
    expect(ids(used.table.resolving)).toEqual(['gp']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('destroy');
    const done = run(used, { type: 'effectStep', ids: ['ce'] });
    expect(done.table.core).toEqual([]);
    expect(ids(done.table.discard)).toEqual(['a1', 'ce', 'gp']);
    expect(logEntryText(done.log[0])).toBe(
      "Used Grav-Plating Trap's order: destroyed Invented Tricorder, destroyed Invented Core Event, discarded Grav-Plating Trap",
    );
  });

  it('cannot be paid with no non-Hand Weapon equipment', () => {
    const s = start([person('p1', 'Invented Holder'), equipment('hw', 'Invented Phaser', 'Hand Weapon.')]);
    expect(run(s, { type: 'useOrder', id: 'gp', order: 0, ids: ['hw'] })).toBe(s);
  });
});

describe('Lustful Distraction (#2403): "Order - Choose an event. The owner of that event shuffles it into his or her deck."', () => {
  const ausf = (id: string) => person(id, `Invented Terran ${id}`, { affiliation: 'starfleet', icons: '[AU]' });
  const start = () =>
    initialGameState(
      table(
        {
          hand: [interrupt('ld', 'Lustful Distraction')],
          core: [event('ce', 'Invented Core Event')],
          drawDeck: [person('d1', 'Invented One')],
        },
        [
          {
            mission: { ...mission('m0', 'Invented Planet'), placedOn: [event('me', 'Invented Mission Event')] },
            awayTeam: [ausf('t1'), ausf('t2'), person('fd', 'Invented Fed', { icons: '[SF]' })],
          },
        ],
      ),
    );

  it('models its play cost and its Order clause (the play from {Watch Dog} is #2518); the prevent waits', () => {
    expect(cardDefinitionOf('Lustful Distraction')?.abilities.map((a) => a.model?.concern ?? null)).toEqual([
      'modifier',
      'modifier',
      'order',
    ]);
    const [row] = MODIFIER_ROWS.filter((r) => r.title === 'Lustful Distraction');
    const holds = (t: TableState) => row.condition!.holds(costFactsSource(costFactsOf(t, [])));
    const t = start().table;
    const one = { ...t, missions: t.missions.map((m, i) => (i === 0 ? { ...m, awayTeam: m.awayTeam.filter((c) => c.id !== 't2') } : m)) };
    expect([holds(t), holds(one)]).toEqual([true, false]);
  });

  it('stops two [AU][SF] personnel, then shuffles a chosen event in play into the draw deck', () => {
    const s = start();
    expect(run(s, { type: 'useOrder', id: 'ld', order: 0, picks: [['t1'], ['fd']] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'ld', order: 0, picks: [['t1'], ['t2']] });
    expect(used.table.missions[0].awayTeam.map((c) => !!c.stopped)).toEqual([true, true, false]);
    // In the resolving zone while its order runs (#2595).
    expect(ids(used.table.resolving)).toEqual(['ld']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('place');
    // Only an event in play: not a personnel.
    expect(run(used, { type: 'effectStep', ids: ['t1'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['me'], order: ['me', 'd1'] });
    expect(done.table.missions[0].mission?.placedOn ?? []).toEqual([]);
    expect(ids(done.table.drawDeck)).toEqual(['me', 'd1']);
    expect(ids(done.table.core)).toEqual(['ce']);
    expect(logEntryText(done.log[0])).toMatch(
      /^Used Lustful Distraction's order: stopped Invented Terran t1, stopped Invented Terran t2, placed Invented Mission Event from play into the draw deck/,
    );
    const placed = gameEventsOf(done.log[0], done.table).flatMap((e) => (e.kind === 'placed' ? [e] : []));
    expect(placed.map((e) => [e.to, e.cards.map((c) => c.id)])).toEqual([['drawDeck', ['me']]]);
  });
});

describe('the clauses of batch 7 left unmodelled (#2403)', () => {
  it('has no definition for Historical Monitor', () => {
    // Historical Monitor: whether the interrupt is shuffled into the deck or removed from the game turns on the top card
    // of an opponent's deck (#1758). Moment of Triumph, once beside it, is modelled since #2558
    // (`sacrificeAndTriumph.test.ts`).
    const titles = new Set(CARD_DEFINITIONS.map((d) => d.title));
    expect(titles.has('Historical Monitor')).toBe(false);
  });
});
