import { readFileSync } from 'fs';
import { resolve } from 'path';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { ORDER_MODELS, orderModelsOf } from '../../../lib/orderModels';
import { clausesOf } from '../../../lib/modelCoverage';
import { cardTitleOf } from '../../../lib/cardTitle';
import { downloadTakes } from '../../../lib/effectSteps';
import { removableDilemmasOf } from '../../../app/decks/practice/orders';

// Issue #1866: the orders of the cards on the table. With invented cards under the titles of the registry, its keys.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const deckCard = (id: string, row: Record<string, unknown> = {}) =>
  card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1', ...row }, { face: 'down' });
const person = (id: string, name: string, affiliation: string, extra: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation, ...extra });
const ship = (id: string, name: string, affiliation: string) =>
  card(id, { type: 'ship', name: name.toLowerCase(), originalName: name, cost: '3', affiliation });
const coreEvent = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name, cost: '1' });

const DAMAR = person('damar', 'Damar Ambitious Glinn', 'cardassian');
const HIDEKI = ship('hideki', 'Hideki Class', 'cardassian');
const RELIANT = ship('reliant', 'U.S.S. Reliant', 'starfleet');

function table(extra: Partial<TableState> = {}, awayTeam: CardInstance[] = [DAMAR]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand: [HIDEKI, RELIANT],
    drawDeck: Array.from({ length: 10 }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'moab iv', originalName: 'Moab IV', missiontype: 'p' }) : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const offered = (game: GameState) => availableOrdersOf(game).map((o) => `${o.name}#${o.model.index}`);

describe('the order registry (#1866)', () => {
  const rows = readFileSync(resolve(process.cwd(), 'public/cards_with_processed_columns.txt'), 'utf8').split('\n').slice(1);
  const texts = new Map(
    rows.map((r) => r.split('\t')).map((c) => [cardTitleOf(c[0] ?? ''), (c[26] ?? '').replace(/^"|"$/g, '').replace(/""/g, '"')]),
  );

  it('names a card of the card data, and an "Order - " clause of its text, for every row', () => {
    for (const model of ORDER_MODELS) {
      const text = texts.get(model.title);
      expect([model.title, text !== undefined]).toEqual([model.title, true]);
      const orders = clausesOf({ name: model.title, type: 'Personnel', gametext: text! }).filter((c) => c.concern === 'order');
      // Roger Korby's text has no dash after "Order" (#2024): "Order  Name a unique personnel …". Transwarp Conduit's
      // text has no "Order" at all (#2612): the whole text is its one order.
      const clause = orders[model.index]?.text.replace(/^Order( -)?\s+/, '') ?? (orders.length ? undefined : text);
      expect([model.title, clause]).toEqual([model.title, model.text]);
    }
  });

  it('finds a card by its name, version suffix and all', () => {
    expect(orderModelsOf('Rule of Acquisition #6 *VP').map((m) => m.title)).toEqual(['Rule of Acquisition #6']);
    expect(orderModelsOf('Rule of Acquisition #62')).toEqual([]);
  });
});

describe('an order with a cost (#1866): Damar Ambitious Glinn', () => {
  it('is offered in the orders segment only, from the away team', () => {
    expect(offered(initialGameState(table()))).toEqual(['Damar Ambitious Glinn#0']);
    expect(offered(initialGameState(table({ segment: 'playAndDraw' })))).toEqual([]);
    expect(offered(initialGameState(table({}, [])))).toEqual([]);
    // In the hand it is no order.
    expect(offered(initialGameState(table({ hand: [DAMAR, HIDEKI] }, [])))).toEqual([]);
  });

  it('discards the [Car] ship, then draws 3 into the same entry, and one undo takes back both', () => {
    const start = initialGameState(table());
    const used = dispatch(start, { type: 'useOrder', id: 'damar', order: 0, ids: ['hideki'] });
    expect(used.table.discard.map((c) => c.id)).toEqual(['hideki']);
    expect(used.log).toHaveLength(1);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('draw');
    // The turn waits for it.
    expect(dispatch(used, { type: 'advanceSegment' })).toBe(used);
    expect(offered(used)).toEqual([]);
    const drew = dispatch(used, { type: 'effectStep' });
    expect(drew.table.hand.map((c) => c.id)).toEqual(['reliant', 'd1', 'd2', 'd3']);
    expect(drew.log).toHaveLength(1);
    expect(lastText(drew)).toBe("Used Damar Ambitious Glinn's order: discarded Hideki Class, drew 3 cards");
    expect(pendingOrderOf(drew)).toBeNull();
    const undone = dispatch(drew, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
  });

  it('refuses a wrong pick, a use outside the orders segment, during an attempt, and while an order is pending', () => {
    const start = initialGameState(table());
    expect(dispatch(start, { type: 'useOrder', id: 'damar', order: 0, ids: ['reliant'] })).toBe(start);
    expect(dispatch(start, { type: 'useOrder', id: 'damar', order: 0 })).toBe(start);
    expect(dispatch(start, { type: 'useOrder', id: 'damar', order: 1, ids: ['hideki'] })).toBe(start);
    const play = initialGameState(table({ segment: 'playAndDraw' }));
    expect(dispatch(play, { type: 'useOrder', id: 'damar', order: 0, ids: ['hideki'] })).toBe(play);
    const attempt = initialGameState(
      table({
        attempt: { missionIndex: 0, personnel: 1, subtract: 0, phase: 'face', drawn: 0, draw: 1, spend: 1 } as TableState['attempt'],
      }),
    );
    expect(dispatch(attempt, { type: 'useOrder', id: 'damar', order: 0, ids: ['hideki'] })).toBe(attempt);
    const second = person('damar2', 'Damar Ambitious Glinn', 'cardassian');
    const two = initialGameState(table({ hand: [HIDEKI, ship('h2', 'Galor', 'cardassian')] }, [DAMAR, second]));
    const used = dispatch(two, { type: 'useOrder', id: 'damar', order: 0, ids: ['hideki'] });
    expect(dispatch(used, { type: 'useOrder', id: 'damar2', order: 0, ids: ['h2'] })).toBe(used);
  });

  it('skips the steps left with effectSkip, and the turn goes on', () => {
    const used = dispatch(initialGameState(table()), { type: 'useOrder', id: 'damar', order: 0, ids: ['hideki'] });
    const skipped = dispatch(used, { type: 'effectSkip' });
    expect(pendingOrderOf(skipped)).toBeNull();
    expect(lastText(skipped)).toBe("Used Damar Ambitious Glinn's order: discarded Hideki Class, skipped the draw");
    expect(dispatch(skipped, { type: 'advanceSegment' }).table.segment).not.toBe('orders');
  });
});

describe('a stopped card executes no order (#2034)', () => {
  // "You may use only unstopped personnel and ships to execute orders; a stopped card cannot execute any further
  // orders." (Rulebook v4, Turn Sequence › Execute Orders, p. 10)
  const DEFIANT = ship('defiant', 'Starship Defiant Ripe for the Taking', 'starfleet');
  const withShip = (s: CardInstance, extra: Partial<TableState> = {}): TableState => {
    const t = table(extra);
    return { ...t, missions: t.missions.map((m, i) => (i === 0 ? { ...m, ships: [s] } : m)) };
  };

  it('offers no order of a stopped personnel, and the order of an unstopped one', () => {
    expect(offered(initialGameState(table({}, [{ ...DAMAR, stopped: true }])))).toEqual([]);
    expect(offered(initialGameState(table({}, [{ ...DAMAR, stopped: false }])))).toEqual(['Damar Ambitious Glinn#0']);
  });

  it('offers no order of a stopped ship, and the order of an unstopped one', () => {
    expect(offered(initialGameState(withShip({ ...DEFIANT, stopped: true })))).toEqual(['Damar Ambitious Glinn#0']);
    expect(offered(initialGameState(withShip(DEFIANT)))).toEqual(['Damar Ambitious Glinn#0', 'Starship Defiant Ripe for the Taking#0']);
  });

  it('offers the order of an event of the core as before', () => {
    expect(offered(initialGameState(table({ core: [coreEvent('debt', 'Indebtedness')] }, [{ ...DAMAR, stopped: true }])))).toEqual([
      'Indebtedness#0',
    ]);
  });

  it("refuses the use of a stopped personnel's order", () => {
    const start = initialGameState(table({}, [{ ...DAMAR, stopped: true }]));
    expect(dispatch(start, { type: 'useOrder', id: 'damar', order: 0 })).toBe(start);
  });
});

describe('once each turn (#1866): Indebtedness', () => {
  const INDEBTEDNESS = coreEvent('debt', 'Indebtedness');
  const start = initialGameState(table({ core: [INDEBTEDNESS] }, []));

  it('offers no second use that turn, one after the next turn, and one again after an undo', () => {
    expect(offered(start)).toEqual(['Indebtedness#0']);
    const used = dispatch(start, { type: 'useOrder', id: 'debt', order: 0 });
    const drew = dispatch(used, { type: 'effectStep' });
    expect(pendingOrderOf(drew)?.stage.lead.kind).toBe('discard');
    const done = dispatch(drew, { type: 'effectStep', ids: ['hideki'] });
    expect(done.log).toHaveLength(1);
    expect(lastText(done)).toBe("Used Indebtedness's order: drew 1 card, then discarded Hideki Class");
    expect(offered(done)).toEqual([]);
    expect(offered(dispatch(done, { type: 'undo' }))).toEqual(['Indebtedness#0']);
    const next = gameReducer(done, { type: 'nextTurn' });
    expect(offered({ ...next, table: { ...next.table, segment: 'orders' } })).toEqual(['Indebtedness#0']);
  });

  it('writes the stages after another entry into an orderEffect entry of their own', () => {
    const used = dispatch(start, { type: 'useOrder', id: 'debt', order: 0 });
    const moved = dispatch(used, { type: 'move', id: 'reliant', to: 'core' });
    const drew = dispatch(moved, { type: 'effectStep' });
    expect(drew.log.map((e) => e.kind)).toEqual(['orderUsed', 'move', 'orderEffect']);
    expect(lastText(drew)).toBe("Indebtedness's order: drew 1 card");
    expect(pendingOrderOf(drew)?.stage.lead.kind).toBe('discard');
    expect(pendingOrderOf(dispatch(drew, { type: 'undo' }))?.stage.lead.kind).toBe('draw');
  });

  it('reads a malformed orderUsed as no order', () => {
    const bad = {
      ...start,
      log: [{ kind: 'orderUsed', id: 'debt', card: 'Indebtedness', order: 'x', turn: 1, segment: 'orders' } as never],
    };
    expect(isRecordEntry(bad.log[0])).toBe(true);
    expect(pendingOrderOf(bad)).toBeNull();
  });
});

describe('a cost that sends the card away (#1866): Four of Nine Heuristics Drone', () => {
  const FOUR = person('four', 'Four of Nine Heuristics Drone', 'borg');
  const uniqueBorg = (id: string, unique: string) =>
    deckCard(id, { type: 'personnel', name: id, originalName: id, affiliation: 'borg', unique });

  it('places her on the bottom, stays pending, and downloads only unique [Bor] personnel, in the shuffle order', () => {
    const deck = [uniqueBorg('u1', 'y'), uniqueBorg('n1', 'n'), uniqueBorg('u2', 'y'), deckCard('d1')];
    const start = initialGameState(table({ drawDeck: deck }, [FOUR]));
    const used = dispatch(start, { type: 'useOrder', id: 'four', order: 0 });
    expect(used.table.drawDeck.map((c) => c.id)).toEqual(['u1', 'n1', 'u2', 'd1', 'four']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('download');
    expect(dispatch(used, { type: 'effectStep', ids: ['n1'] })).toBe(used);
    const action = withShuffleOrders(used.table, { type: 'effectStep', ids: ['u1', 'u2'] }, used.log);
    const order = action.type === 'effectStep' ? action.order : undefined;
    expect(order?.slice().sort()).toEqual(['d1', 'four', 'n1']);
    const done = gameReducer(used, action);
    expect(done.table.hand.map((c) => c.id)).toEqual(['hideki', 'reliant', 'u1', 'u2']);
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(order);
    expect(lastText(done)).toBe(
      "Used Four of Nine Heuristics Drone's order: placed Four of Nine Heuristics Drone on the bottom of the draw deck, downloaded u1 and u2, shuffled the draw deck",
    );
  });
});

describe('a stop of one of your personnel (#1866): Rule of Acquisition #6', () => {
  it('stops the chosen [Fer] personnel and draws a card', () => {
    const quark = person('quark', 'Quark', 'ferengi');
    const start = initialGameState(table({ core: [coreEvent('roa', 'Rule of Acquisition #6')] }, [quark, DAMAR]));
    expect(dispatch(start, { type: 'useOrder', id: 'roa', order: 0, ids: ['damar'] })).toBe(start);
    const used = dispatch(start, { type: 'useOrder', id: 'roa', order: 0, ids: ['quark'] });
    expect(used.table.missions[0].awayTeam[0].stopped).toBe(true);
    const drew = dispatch(used, { type: 'effectStep' });
    expect(lastText(drew)).toBe("Used Rule of Acquisition #6's order: stopped Quark, drew 1 card");
  });
});

describe('a card present to place (#1866): Charles Tucker III Horse Trader', () => {
  it('places the equipment of his away team on the bottom, refuses any other card, and draws two', () => {
    const tucker = person('tucker', 'Charles Tucker III Horse Trader', 'starfleet');
    const ally = person('ally', 'Ally', 'starfleet');
    const kit = card('kit', { type: 'equipment', name: 'kit', originalName: 'Kit', cost: '1' });
    const start = initialGameState(table({}, [tucker, ally, kit]));
    expect(offered(start)).toContain('Charles Tucker III Horse Trader#0');
    expect(dispatch(start, { type: 'useOrder', id: 'tucker', order: 0, ids: ['ally'] })).toBe(start);
    expect(dispatch(start, { type: 'useOrder', id: 'tucker', order: 0 })).toBe(start);
    const used = dispatch(start, { type: 'useOrder', id: 'tucker', order: 0, ids: ['kit'] });
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['tucker', 'ally']);
    expect(used.table.drawDeck[used.table.drawDeck.length - 1].id).toBe('kit');
    const drew = dispatch(used, { type: 'effectStep' });
    expect(drew.table.hand.map((c) => c.id)).toEqual(['hideki', 'reliant', 'd1', 'd2']);
    expect(lastText(drew)).toBe("Used Charles Tucker III Horse Trader's order: placed Kit on the bottom of the draw deck, drew 2 cards");
    expect(offered(drew)).not.toContain('Charles Tucker III Horse Trader#0');
  });
});

describe('a discard by title (#1960): Revised Doctor Mass Murderer', () => {
  it('takes only a card titled The Doctor or Revised Doctor, downloads only an interrupt, and shuffles', () => {
    const revised = person('revised', 'Revised Doctor Mass Murderer', 'federation');
    const doctor = person('doctor', 'The Doctor Emergency Medical Hologram', 'federation', { title: 'the doctor' });
    const other = person('other', 'Doctorate Holder', 'federation');
    const deck = [deckCard('i1', { type: 'interrupt' }), deckCard('e1'), deckCard('i2', { type: 'interrupt' })];
    const start = initialGameState(table({ hand: [other, doctor], drawDeck: deck }, [revised]));
    expect(offered(start)).toContain('Revised Doctor Mass Murderer#0');
    expect(dispatch(start, { type: 'useOrder', id: 'revised', order: 0, ids: ['other'] })).toBe(start);
    const used = dispatch(start, { type: 'useOrder', id: 'revised', order: 0, ids: ['doctor'] });
    expect(used.table.discard.map((c) => c.id)).toEqual(['doctor']);
    expect(dispatch(used, { type: 'effectStep', ids: ['e1'] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', ids: ['i2'] });
    expect(done.table.hand.map((c) => c.id)).toEqual(['other', 'i2']);
    expect(done.table.drawDeck.map((c) => c.id).sort()).toEqual(['e1', 'i1']);
    expect(lastText(done)).toBe(
      "Used Revised Doctor Mass Murderer's order: discarded The Doctor Emergency Medical Hologram, downloaded Card i2, shuffled the draw deck",
    );
    expect(done.log).toHaveLength(1);
    expect(dispatch(done, { type: 'undo' }).table).toBe(start.table);
  });
});

describe('a keyword with a value (#1960): Stewart Rivers Patriotic Engineer', () => {
  it('discards a "Decay: 3." event, downloads a non-Decay event or interrupt, once each turn', () => {
    const stewart = person('stewart', 'Stewart Rivers Patriotic Engineer', 'starfleet');
    const decay = card('decay', { type: 'event', name: 'rotting', originalName: 'Rotting', cost: '1', keywords: 'Decay: 3.' });
    const plain = card('plain', { type: 'event', name: 'plain', originalName: 'Plain', cost: '1' });
    const deck = [
      deckCard('dd', { keywords: 'Decay: 3.' }),
      deckCard('e1'),
      deckCard('i1', { type: 'interrupt' }),
      deckCard('p1', { type: 'personnel' }),
    ];
    const start = initialGameState(table({ hand: [plain, decay], drawDeck: deck }, [stewart]));
    expect(dispatch(start, { type: 'useOrder', id: 'stewart', order: 0, ids: ['plain'] })).toBe(start);
    const used = dispatch(start, { type: 'useOrder', id: 'stewart', order: 0, ids: ['decay'] });
    expect(dispatch(used, { type: 'effectStep', ids: ['dd'] })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', ids: ['p1'] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', ids: ['i1'] });
    expect(done.table.hand.map((c) => c.id)).toEqual(['plain', 'i1']);
    expect(offered(done)).not.toContain('Stewart Rivers Patriotic Engineer#0');
  });

  it('reads a real "Decay: N" keyword of the card data as Decay', () => {
    const rows = readFileSync(resolve(process.cwd(), 'public/cards_with_processed_columns.txt'), 'utf8').split('\n').slice(1);
    const row = rows
      .map((r) => r.split('\t').map((c) => c.replace(/^"|"$/g, '')))
      .find((c) => c[6] === 'Event' && /Decay: \d/.test(c[16] ?? ''));
    expect(row).toBeDefined();
    const real = { type: 'event', name: row![0], keywords: row![16] } as never;
    expect(downloadTakes({ test: [{ types: ['event'], keywords: ['decay'] }] }, real)).toBe(true);
    expect(downloadTakes({ test: [{ types: ['event'], notKeywords: ['decay'] }] }, real)).toBe(false);
  });
});

describe('a stop of a personnel present (#1960): Anij Guiding Light', () => {
  it('stops only a personnel of her own away team, herself too, and draws a card', () => {
    const anij = person('anij', 'Anij Guiding Light', 'non-aligned');
    const ally = person('ally', 'Ally', 'non-aligned');
    const far = person('far', 'Far Away', 'non-aligned');
    const base = table({}, [anij, ally]);
    const missions = base.missions.map((m, i) => (i === 1 ? { ...m, awayTeam: [far] } : m));
    const start = initialGameState({ ...base, missions });
    expect(dispatch(start, { type: 'useOrder', id: 'anij', order: 0, ids: ['far'] })).toBe(start);
    expect(dispatch(start, { type: 'useOrder', id: 'anij', order: 0, ids: ['anij'] })).not.toBe(start);
    const used = dispatch(start, { type: 'useOrder', id: 'anij', order: 0, ids: ['ally'] });
    expect(used.table.missions[0].awayTeam[1].stopped).toBe(true);
    const drew = dispatch(used, { type: 'effectStep' });
    expect(lastText(drew)).toBe("Used Anij Guiding Light's order: stopped Ally, drew 1 card");
  });
});

describe('a cost that destroys the card and a step that removes a dilemma (#2013): Borg Nanoprobes', () => {
  const NANOPROBES = card('nano', { type: 'equipment', name: 'borg nanoprobes', originalName: 'Borg Nanoprobes', cost: '5' });
  const dilemma = (id: string, extra: Partial<CardInstance> = {}) =>
    card(id, { type: 'dilemma', name: id, originalName: `Dilemma ${id}` }, extra);
  const OVERSEER = coreEvent('overseer', 'Invented Overseer');
  const withDilemmas = (awayTeam: CardInstance[] = [NANOPROBES]) => {
    const base = table(
      { core: [dilemma('free'), dilemma('covered', { placedOn: [OVERSEER] }), coreEvent('ev', 'Invented Event')] },
      awayTeam,
    );
    const missions = base.missions.map((s, i) =>
      i === 0 && s.mission ? { ...s, mission: { ...s.mission, placedOn: [dilemma('onMission')] }, underMission: [dilemma('under')] } : s,
    );
    return { ...base, missions };
  };
  const removable = (t: TableState) => removableDilemmasOf(t).map((c) => c.id);

  it('is offered from an away team and a crew', () => {
    expect(offered(initialGameState(table({}, [NANOPROBES])))).toEqual(['Borg Nanoprobes#0']);
    const crewed = table({}, []);
    crewed.missions[0] = { ...crewed.missions[0], ships: [{ ...HIDEKI, crew: [NANOPROBES] }] };
    expect(offered(initialGameState({ ...crewed, hand: [] }))).toEqual(['Borg Nanoprobes#0']);
  });

  it('takes the dilemmas of the core and on a mission with no card on them, never one under a mission or another card', () => {
    expect(removable(withDilemmas())).toEqual(['free', 'onMission']);
  });

  it('destroys the equipment, removes the picked dilemma from the game, and one undo takes back both', () => {
    const start = initialGameState(withDilemmas());
    const used = dispatch(start, { type: 'useOrder', id: 'nano', order: 0 });
    expect(used.table.discard.map((c) => [c.id, c.removedFromGame ?? false])).toEqual([['nano', false]]);
    expect(used.table.missions[0].awayTeam).toEqual([]);
    expect(lastText(used)).toBe("Used Borg Nanoprobes's order: destroyed Borg Nanoprobes");
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('removeFromGame');
    // A pick that is not a candidate changes nothing.
    for (const id of ['covered', 'under', 'ev']) expect(dispatch(used, { type: 'effectStep', ids: [id] })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', ids: ['free', 'onMission'] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', ids: ['onMission'] });
    expect(done.table.missions[0].mission?.placedOn ?? []).toEqual([]);
    expect(done.table.discard.map((c) => [c.id, c.removedFromGame ?? false])).toEqual([
      ['nano', false],
      ['onMission', true],
    ]);
    expect(done.log).toHaveLength(1);
    expect(lastText(done)).toBe("Used Borg Nanoprobes's order: destroyed Borg Nanoprobes, removed Dilemma onMission from the game");
    expect(pendingOrderOf(done)).toBeNull();
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
    // A restored log with the new records validates.
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe(lastText(done));
  });

  it('with no dilemma to remove, is still offered, still pays, and ends with the step skipped', () => {
    const start = initialGameState(table({}, [NANOPROBES]));
    expect(removable(start.table)).toEqual([]);
    const used = dispatch(start, { type: 'useOrder', id: 'nano', order: 0 });
    expect(used.table.discard.map((c) => c.id)).toEqual(['nano']);
    const skipped = dispatch(used, { type: 'effectSkip' });
    expect(pendingOrderOf(skipped)).toBeNull();
    expect(skipped.table.discard.map((c) => c.id)).toEqual(['nano']);
    expect(lastText(skipped)).toBe("Used Borg Nanoprobes's order: destroyed Borg Nanoprobes, skipped the remove");
  });
});

describe('a cost of cards from hand to the bottom, and a counted download (#2022): Sulan Chief Surgeon', () => {
  const SULAN = person('sulan', 'Sulan Chief Surgeon', 'vidiian');
  const A = coreEvent('a', 'Invented A');
  const B = coreEvent('b', 'Invented B');
  const C = coreEvent('c', 'Invented C');
  const deck = () => [
    deckCard('cap', { keywords: 'Assault. Capture.' }),
    deckCard('plain'),
    deckCard('pun', { type: 'interrupt', keywords: 'Punishment.' }),
    deckCard('cap2', { keywords: 'Capture.' }),
  ];
  // Sulan in the away team at mission 0, and the first `completed` of the mission slots completed, each with a mission.
  const sulanTable = (completed: number, hand: CardInstance[] = [A, B, C]) => {
    const base = table({ hand, drawDeck: deck() }, [SULAN]);
    const mission = (i: number) => card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'p' });
    return {
      ...base,
      missions: base.missions.map((s, i) => (i < completed ? { ...s, mission: s.mission ?? mission(i), completed: true } : s)),
    };
  };
  const use = (game: GameState, ids: string[]) => dispatch(game, { type: 'useOrder', id: 'sulan', order: 0, ids });

  it('takes its cost from the hand, and puts the pick on the bottom of the draw deck in the order picked', () => {
    const start = initialGameState(sulanTable(0));
    expect(offered(start)).toEqual(['Sulan Chief Surgeon#0']);
    const used = use(start, ['c', 'a']);
    expect(used.table.hand.map((c) => c.id)).toEqual(['b']);
    expect(used.table.drawDeck.map((c) => c.id)).toEqual(['cap', 'plain', 'pun', 'cap2', 'c', 'a']);
    expect(lastText(used)).toBe("Used Sulan Chief Surgeon's order: placed Invented C and Invented A on the bottom of the draw deck");
  });

  it('refuses a pick of one, a card not in hand, a card twice, and a hand of fewer than two cards', () => {
    const start = initialGameState(sulanTable(1));
    expect(use(start, ['a'])).toBe(start);
    expect(use(start, ['a', 'cap'])).toBe(start);
    expect(use(start, ['a', 'a'])).toBe(start);
    expect(use(start, ['a', 'b', 'c'])).toBe(start);
    const one = initialGameState(sulanTable(1, [A]));
    expect(use(one, ['a'])).toBe(one);
  });

  it('downloads one card for each completed mission: none with none completed, so the stage is skipped', () => {
    const used = use(initialGameState(sulanTable(0)), ['a', 'b']);
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('download');
    expect(dispatch(used, { type: 'effectStep', ids: ['cap'] })).toBe(used);
    const skipped = dispatch(used, { type: 'effectSkip' });
    expect(pendingOrderOf(skipped)).toBeNull();
    expect(skipped.table.hand.map((c) => c.id)).toEqual(['c']);
    expect(lastText(skipped)).toBe(
      "Used Sulan Chief Surgeon's order: placed Invented A and Invented B on the bottom of the draw deck, skipped the download",
    );
  });

  it('with one completed mission, takes one Capture or Punishment card and refuses two', () => {
    const used = use(initialGameState(sulanTable(1)), ['a', 'b']);
    expect(dispatch(used, { type: 'effectStep', ids: ['cap', 'pun'] })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', ids: ['plain'] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', ids: ['pun'] });
    expect(done.table.hand.map((c) => c.id)).toEqual(['c', 'pun']);
  });

  it('with two completed missions, takes two, shuffles, and one undo takes back the cost and the download', () => {
    const start = initialGameState(sulanTable(2));
    const used = use(start, ['b', 'a']);
    expect(dispatch(used, { type: 'effectStep', ids: ['cap', 'pun', 'cap2'] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', ids: ['cap', 'cap2'] });
    expect(done.table.hand.map((c) => c.id)).toEqual(['c', 'cap', 'cap2']);
    expect(done.table.drawDeck.map((c) => c.id).sort()).toEqual(['a', 'b', 'plain', 'pun']);
    expect(done.log).toHaveLength(1);
    expect(lastText(done)).toBe(
      "Used Sulan Chief Surgeon's order: placed Invented B and Invented A on the bottom of the draw deck, downloaded Card cap and Card cap2, shuffled the draw deck",
    );
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(start.table);
    expect(undone.log).toEqual([]);
    // A restored log with the new records validates.
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe(lastText(done));
  });
});
