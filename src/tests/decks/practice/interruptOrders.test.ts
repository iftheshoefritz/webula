import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { orderModelsOf } from '../../../lib/orderModels';
import { clauseUseLimit, ONE_COPY_EACH_TURN } from '../../../lib/useLimit';
import { cardDefinitionOf } from '../../../lib/cards';
import { abilityOfClause } from '../../../lib/modelCoverage';
import { MODIFIER_ROWS } from '../../../lib/modifiers';
import { costFactsSource } from '../../../lib/costModels/factsSource';
import { costFactsOf } from '../../../app/decks/practice/costFacts';

// Issue #2402 (batch 6 of #2361): the interrupts whose clause is an Order on the player's own table. An interrupt's
// order is used from the hand, and its use plays it: "You may execute only one order at a time. This includes playing
// interrupts; if an interrupt uses the word "Order" in its effect, you cannot play it while you are executing another
// order." (Rulebook v4, 2. Execute Orders, p. 10) An interrupt "which you destroy (place in your discard pile) after you
// play it" (Types of Cards › Interrupt, p. 5). The interrupts are the real cards; the other cards are invented.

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
const dilemma = (id: string, name: string) => card(id, { type: 'dilemma', name: name.toLowerCase(), originalName: name });
const mission = (id: string, name: string, missiontype: string, quadrant: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant });
const ship = (id: string, name: string, crew: CardInstance[]): CardInstance => ({
  ...card(id, { type: 'ship', name: name.toLowerCase(), originalName: name }),
  crew,
});

const DECK = [person('d1', 'Invented One'), person('d2', 'Invented Two'), person('d3', 'Invented Three')];

function table(over: Partial<TableState> = {}, slots: Partial<TableState['missions'][number]>[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    drawDeck: DECK,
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

describe('Defend It and Hope and Stunning Reversal (#2402): "Order - Stop your Leadership personnel to draw two cards."', () => {
  const leader = person('lead', 'Invented Leader', { skills: 'Leadership' });
  const other = person('oth', 'Invented Other', { skills: 'Medical' });
  const start = (name = 'Defend It and Hope') =>
    initialGameState(
      table({ hand: [interrupt('dih', name)] }, [{ mission: mission('m0', 'Invented Planet', 'P', 'A'), awayTeam: [leader, other] }]),
    );

  it('models only the Order clause of each, a stop of a Leadership personnel and a draw of two', () => {
    for (const title of ['Defend It and Hope', 'Stunning Reversal']) {
      const [row] = orderModelsOf(title);
      expect(row.text).toBe('Stop your Leadership personnel to draw two cards.');
      expect(row.steps).toEqual([{ kind: 'draw', count: { kind: 'fixed', count: 2 } }]);
      // The combat clause waits for a model of combat: the definition holds the order alone.
      expect(cardDefinitionOf(title)?.abilities).toHaveLength(1);
    }
  });

  it('offers the order from the hand in the orders segment only', () => {
    expect(offered(start())).toEqual([['dih', 0]]);
    expect(offered(initialGameState({ ...start().table, segment: 'playAndDraw' }))).toEqual([]);
  });

  it('stops the Leadership personnel, plays the interrupt to the discard pile and draws two, in one entry', () => {
    const s = start('Stunning Reversal');
    // Only a Leadership personnel pays the cost.
    expect(run(s, { type: 'useOrder', id: 'dih', order: 0, ids: ['oth'] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'dih', order: 0, ids: ['lead'] });
    expect(used.table.hand).toEqual([]);
    // In the resolving zone while its order runs (#2595).
    expect(used.table.resolving.map((c) => c.id)).toEqual(['dih']);
    expect(used.table.missions[0].awayTeam.find((c) => c.id === 'lead')?.stopped).toBe(true);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('draw');
    // One order at a time: no other order while this one is in progress.
    expect(offered(used)).toEqual([]);
    const done = run(used, { type: 'effectStep' });
    expect(done.table.hand.map((c) => c.id)).toEqual(['d1', 'd2']);
    expect(done.log).toHaveLength(1);
    expect(logEntryText(done.log[0])).toBe(
      "Used Stunning Reversal's order: stopped Invented Leader, drew 2 cards, discarded Stunning Reversal",
    );
    expect(run(done, { type: 'undo' }).table).toBe(s.table);
  });
});

describe('Alternate Identity (#2402): "Order - Replace a [Rom] personnel you command with a [Rom] personnel from your hand."', () => {
  const rom = (id: string, name: string) => person(id, name, { affiliation: 'romulan' });
  const start = () =>
    initialGameState(
      table({ hand: [interrupt('ai', 'Alternate Identity'), rom('hr', 'Invented Hand Romulan'), person('hf', 'Invented Hand Fed')] }, [
        {
          mission: mission('m0', 'Invented Planet', 'P', 'A'),
          awayTeam: [rom('tr', 'Invented Table Romulan'), person('tf', 'Invented Table Fed')],
        },
      ]),
    );

  it('replaces a [Rom] personnel with a [Rom] personnel of the hand, the replaced one to the discard pile', () => {
    const s = start();
    const used = run(s, { type: 'useOrder', id: 'ai', order: 0 });
    // In the resolving zone while its order runs (#2595).
    expect(used.table.resolving.map((c) => c.id)).toEqual(['ai']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('exchange');
    // Both sides must be [Rom].
    expect(run(used, { type: 'effectStep', tableId: 'tf', handId: 'hr' })).toBe(used);
    expect(run(used, { type: 'effectStep', tableId: 'tr', handId: 'hf' })).toBe(used);
    const done = run(used, { type: 'effectStep', tableId: 'tr', handId: 'hr' });
    expect(done.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['tf', 'hr']);
    expect(done.table.discard.map((c) => c.id)).toEqual(['tr', 'ai']);
    expect(done.table.hand.map((c) => c.id)).toEqual(['hf']);
    expect(pendingOrderOf(done)).toBeNull();
  });
});

describe('Old Feelings (#2402): "Order - Stop two of your personnel to choose one: …"', () => {
  const start = () =>
    initialGameState(
      table(
        {
          hand: [interrupt('of', 'Old Feelings')],
          core: [dilemma('cd', 'Invented Core Dilemma')],
          discard: [person('dp', 'Invented Lost'), card('de', { type: 'event', name: 'invented event', originalName: 'Invented Event' })],
        },
        [
          {
            mission: { ...mission('m0', 'Invented Planet', 'P', 'A'), placedOn: [dilemma('md', 'Invented Mission Dilemma')] },
            awayTeam: [person('p1', 'Invented P1'), person('p2', 'Invented P2'), person('p3', 'Invented P3')],
          },
        ],
      ),
    );
  const use: GameAction = { type: 'useOrder', id: 'of', order: 0, picks: [['p1'], ['p2']] };

  it('stops two personnel as its cost', () => {
    const s = start();
    expect(run(s, { type: 'useOrder', id: 'of', order: 0, picks: [['p1'], ['p1']] })).toBe(s);
    const used = run(s, use);
    expect(used.table.missions[0].awayTeam.map((c) => !!c.stopped)).toEqual([true, true, false]);
    expect(used.table.discard.map((c) => c.id)).toEqual(['dp', 'de']);
    // In the resolving zone while its order runs (#2595).
    expect(used.table.resolving.map((c) => c.id)).toEqual(['of']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('chooseOne');
  });

  it('removes a dilemma with no cards on it in the core from the game, never one on a mission card', () => {
    const chosen = run(start(), use, { type: 'effectStep', option: 0 });
    expect(pendingOrderOf(chosen)?.stage.lead.kind).toBe('removeFromGame');
    expect(run(chosen, { type: 'effectStep', ids: ['md'] })).toBe(chosen);
    const done = run(chosen, { type: 'effectStep', ids: ['cd'] });
    expect(done.table.core).toEqual([]);
    expect(done.table.discard.find((c) => c.id === 'cd')?.removedFromGame).toBe(true);
  });

  it('places a personnel of the discard pile on the bottom of the draw deck, never another card', () => {
    const chosen = run(start(), use, { type: 'effectStep', option: 1 });
    expect(pendingOrderOf(chosen)?.stage.lead.kind).toBe('place');
    expect(run(chosen, { type: 'effectStep', ids: ['de'] })).toBe(chosen);
    const done = run(chosen, { type: 'effectStep', ids: ['dp'] });
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['d1', 'd2', 'd3', 'dp']);
    expect(logEntryText(done.log[0])).toBe(
      "Used Old Feelings's order: stopped Invented P1, stopped Invented P2, chose to take a personnel from your discard pile and place him or her on the bottom of his or her owner's deck, then took Invented Lost from the discard pile onto the bottom of the draw deck, discarded Old Feelings",
    );
    const placed = gameEventsOf(done.log[0], done.table).flatMap((e) => (e.kind === 'placed' ? [e] : []));
    expect(placed.map((e) => [e.to, e.cards.map((c) => c.id)])).toEqual([['drawDeckBottom', ['dp']]]);
  });
});

describe('Signs of Sentience (#2402): "To play this interrupt, stop your Android and your non-Android present together."', () => {
  const start = () =>
    initialGameState(
      table(
        {
          hand: [interrupt('ss', 'Signs of Sentience')],
          discard: [
            person('da', 'Invented Lost Android', { species: 'Android' }),
            person('dh', 'Invented Lost Human', { species: 'Human' }),
          ],
        },
        [
          {
            mission: mission('m0', 'Invented Planet', 'P', 'A'),
            awayTeam: [person('an', 'Invented Android', { species: 'Android' }), person('hu', 'Invented Human', { species: 'Human' })],
          },
        ],
      ),
    );

  it('offers both orders: the second, a destroy by a count of the revealed hand, since #2555', () => {
    expect(offered(start())).toEqual([
      ['ss', 0],
      ['ss', 1],
    ]);
    expect(cardDefinitionOf('Signs of Sentience')?.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'order', 'order']);
  });

  it('stops an Android and a non-Android, then places an Android of the discard pile on the bottom of the deck', () => {
    const s = start();
    expect(run(s, { type: 'useOrder', id: 'ss', order: 0, picks: [['hu'], ['an']] })).toBe(s);
    const used = run(s, { type: 'useOrder', id: 'ss', order: 0, picks: [['an'], ['hu']] });
    expect(used.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
    expect(run(used, { type: 'effectStep', ids: ['dh'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['da'] });
    expect(done.table.drawDeck.at(-1)?.id).toBe('da');
    expect(done.table.discard.map((c) => c.id)).toEqual(['dh', 'ss']);
  });
});

describe('Homeward Bound (#2402)', () => {
  const voy = (id: string, stopped = false) => ({
    ...person(id, `Invented Voyager ${id}`, { icons: '[Voy]' }),
    ...(stopped ? { stopped: true } : {}),
  });
  // A completed [DQ] space mission with a crew, an away team at a planet mission, and three unstopped [Voy] personnel:
  // a stopped personnel's icons cannot be used (Glossary › stopped, p. 20), so the stopped ones do not count.
  const start = (planet = true, hand = [interrupt('hb', 'Homeward Bound')]) =>
    initialGameState(
      table({ hand, score: 20 }, [
        {
          mission: mission('m0', 'Invented Delta Space', 'S', 'D'),
          completed: true,
          ships: [ship('sh', 'Invented Ship', [voy('v1', true), voy('v2'), voy('v3', true)])],
        },
        {
          mission: planet ? mission('m1', 'Invented Planet', 'P', 'A') : mission('m1', 'Invented Space', 'S', 'A'),
          awayTeam: [voy('v4', true), voy('v5'), voy('v6')],
        },
      ]),
    );

  it('reads "only one copy of this interrupt each turn" as a limit of every copy', () => {
    expect(clauseUseLimit('You may only play one copy of this interrupt each turn.')).toEqual(ONE_COPY_EACH_TURN);
    expect(clauseUseLimit('You may play only one copy of this interrupt each turn.')).toEqual(ONE_COPY_EACH_TURN);
    expect(orderModelsOf('Homeward Bound')[0].limit).toEqual(ONE_COPY_EACH_TURN);
  });

  it('loses 5 points with a planet mission, unstops each stopped personnel at a [DQ] space mission, and is removed from the game', () => {
    const s = start();
    const used = run(s, { type: 'useOrder', id: 'hb', order: 0 });
    // In the resolving zone while its order runs (#2595).
    expect(used.table.resolving.map((c) => c.id)).toEqual(['hb']);
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('score');
    const scored = run(used, { type: 'effectStep' });
    expect(scored.table.score).toBe(15);
    expect(pendingOrderOf(scored)?.stage.lead.kind).toBe('unstop');
    const done = run(scored, { type: 'effectStep' });
    expect(done.table.missions[0].ships[0].crew!.map((c) => !!c.stopped)).toEqual([false, false, false]);
    // The away team at the planet mission is not at a [DQ] space mission.
    expect(done.table.missions[1].awayTeam[0].stopped).toBe(true);
    expect(logEntryText(done.log[0])).toBe(
      "Used Homeward Bound's order: lost 5 points, then unstopped Invented Voyager v1 and Invented Voyager v3, removed Homeward Bound from the game",
    );
  });

  it('loses no points without a planet mission', () => {
    const scored = run(start(false), { type: 'useOrder', id: 'hb', order: 0 }, { type: 'effectStep' });
    expect(scored.table.score).toBe(20);
  });

  it('"When you play this interrupt, if you command a planet mission, lose 5 points." has its own ability, lost once (#2507)', () => {
    const clause = 'When you play this interrupt, if you command a planet mission, lose 5 points.';
    const ability = abilityOfClause(cardDefinitionOf('Homeward Bound'), clause);
    expect([ability?.clause, ability?.model?.concern, ability?.mandatory]).toEqual([clause, 'play', true]);
    // The order's use is the play: its steps hold the one loss, and the whole use loses 5, not 10.
    expect(orderModelsOf('Homeward Bound')[0].steps.filter((st) => st.kind === 'score')).toHaveLength(1);
    const done = run(start(), { type: 'useOrder', id: 'hb', order: 0 }, { type: 'effectStep' }, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.table.score).toBe(15);
  });

  it('shows its play requirement as not met, and still offers the order', () => {
    const s = start();
    const unmet = initialGameState({ ...s.table, missions: s.table.missions.map((m, i) => (i === 0 ? { ...m, completed: false } : m)) });
    expect(offered(unmet)).toEqual([['hb', 0]]);
    expect(pendingOrderOf(run(unmet, { type: 'useOrder', id: 'hb', order: 0 }))?.condition?.status).toBe('notMet');
  });

  it('offers one copy each turn: after one copy is played, a second copy waits for the next turn', () => {
    const s = start(true, [interrupt('hb', 'Homeward Bound'), interrupt('hb2', 'Homeward Bound')]);
    expect(offered(s)).toEqual([
      ['hb', 0],
      ['hb2', 0],
    ]);
    const done = run(s, { type: 'useOrder', id: 'hb', order: 0 }, { type: 'effectStep' }, { type: 'effectStep' });
    expect(pendingOrderOf(done)).toBeNull();
    expect(offered(done)).toEqual([]);
    expect(offered({ ...done, table: { ...done.table, turn: done.table.turn + 1 } })).toEqual([['hb2', 0]]);
  });

  it('warns on a play without its play requirement, as Signs of Sentience does', () => {
    const met = start().table;
    const unmet = { ...met, missions: met.missions.map((m, i) => (i === 0 ? { ...m, completed: false } : m)) };
    for (const title of ['Homeward Bound', 'Signs of Sentience']) {
      const [row] = MODIFIER_ROWS.filter((r) => r.title === title);
      expect(row.changes.play).toBe('forbid');
    }
    const [row] = MODIFIER_ROWS.filter((r) => r.title === 'Homeward Bound');
    const holds = (t: TableState) => row.condition!.holds(costFactsSource(costFactsOf(t, [])));
    expect([holds(met), holds(unmet)]).toEqual([true, false]);
  });
});
