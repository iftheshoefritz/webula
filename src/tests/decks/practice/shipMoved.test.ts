import { readFileSync } from 'fs';
import { join } from 'path';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, triggerCostCandidates } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { cardTitleOf } from '../../../lib/cardTitle';
import { TIMING_EVENTS } from '../../../lib/cards/model';

// Issue #2153 (part A of #2091): the `shipMoved` event of the Move a Ship order, and the "When … moves" cards that wait
// for it. "This order allows you to move your ship from one mission to another." (Rulebook v4, 2. Execute Orders ›
// Order – Move a Ship, p. 10). The three cards are the real rows of the card data; the rest of the table is invented.

// The rows are read by hand, normalised as `parseCardData` does: Jest does not load the real d3.
const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, unknown> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    return row;
  });
})();
const real = (id: string, title: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = data.find((r) => cardTitleOf(String(r.originalName)) === title);
  if (!row) throw new Error(`no row for ${title}`);
  return { id, card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'], face: 'up', ...extra };
};

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string, extra: Record<string, unknown> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'ferengi', ...extra });
const ship = (id: string, name: string, crew: CardInstance[] = []) =>
  card(id, { type: 'ship', name: name.toLowerCase(), originalName: name, cost: '3', range: '9', affiliation: 'ferengi' }, { crew });
const mission = (id: string, name: string, quadrant: string, missiontype: string, span = '2') =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, missiontype, quadrant, span });
const deckCard = (id: string, extra: Record<string, unknown> = {}) =>
  card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1', ...extra }, { face: 'down' });

const HQ = mission('hq', 'Home Base', 'a', 'h');
const NEAR = mission('near', 'Near Rock', 'a', 's');
const FAR = mission('far', 'Far Rock', 'g', 's');

function table(slots: Partial<TableState['missions'][number]>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    drawDeck: Array.from({ length: 6 }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: [HQ, NEAR, FAR][i] ?? null,
      ships: [],
      awayTeam: [],
      underMission: [],
      ...slots[i],
    })),
    ...extra,
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const moveShip = (game: GameState, id: string, missionIndex: number) =>
  send(game, { type: 'move', id, to: { zone: 'shipRow', missionIndex } });
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => `${o.name}@${o.target.source}`);
const lastEvents = (game: GameState) => {
  const log = game.log;
  return gameEventsOf(log[log.length - 1], game.table, log[log.length - 2]).filter((e) => e.kind === 'shipMoved');
};
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('the shipMoved event (#2153)', () => {
  const quark = person('quark', 'Quark');
  const start = initialGameState(table([{ ships: [ship('s1', 'Trader', [quark])] }]));

  it('comes after the ship is at its destination, at the step ship.moved, for a Move a Ship order', () => {
    const moved = moveShip(start, 's1', 2);
    expect(moved.table.missions[2].ships.map((s) => s.id)).toEqual(['s1']);
    expect(lastEvents(moved)).toEqual([
      {
        kind: 'shipMoved',
        ship: { id: 's1', name: 'Trader' },
        from: { missionIndex: 0, quadrant: 'a', headquarters: true },
        to: { missionIndex: 2, quadrant: 'g', headquarters: false },
        step: 'ship.moved',
      },
    ]);
    // Its step follows the one about to move.
    expect(TIMING_EVENTS.indexOf('ship.moved')).toBe(TIMING_EVENTS.indexOf('ship.aboutToMove') + 1);
  });

  it('gives none for a ship moved as a fix in play and draw or in discard, a crew move or an away-team move', () => {
    for (const segment of ['playAndDraw', 'discard'] as const) {
      const fix = initialGameState(table([{ ships: [ship('s1', 'Trader', [quark])] }], { segment }));
      expect(lastEvents(moveShip(fix, 's1', 2))).toEqual([]);
    }
    const two = initialGameState(
      table([{ ships: [ship('s1', 'Trader', [quark])], awayTeam: [person('rom', 'Rom')] }, { ships: [ship('s2', 'Hauler')] }]),
    );
    expect(lastEvents(send(two, { type: 'move', id: 'quark', to: { zone: 'crew', shipId: 's2' } }))).toEqual([]);
    expect(lastEvents(send(two, { type: 'move', id: 'rom', to: { zone: 'missionPile', missionIndex: 1, pile: 'awayTeam' } }))).toEqual([]);
  });

  it('is derived from the log, so an undo, a redo and a reload agree', () => {
    const moved = moveShip(start, 's1', 2);
    const undone = gameReducer(moved, { type: 'undo' });
    expect(undone.log).toEqual(start.log);
    const redone = gameReducer(undone, { type: 'redo' });
    expect(lastEvents(redone)).toEqual(lastEvents(moved));
    const reloaded: GameState = JSON.parse(JSON.stringify(moved));
    expect(lastEvents(reloaded)).toEqual(lastEvents(moved));
  });
});

describe('Donatu Corridor Cargo Haul (#2153)', () => {
  // "When your ship moves to this mission, if it is incomplete, you may stop one of your Acquisition personnel aboard
  // to draw a card."
  const donatu = real('donatu', 'Donatu Corridor Cargo Haul');
  const trader = (id: string, crew: CardInstance[]) => ship(id, 'Trader', crew);
  const quark = person('quark', 'Quark', { skills: 'Acquisition' });
  const rom = person('rom', 'Rom', { skills: 'Engineer' });
  const at = (crew: CardInstance[], completed = false) =>
    initialGameState(table([{ ships: [trader('s1', crew)] }, { mission: donatu, ...(completed ? { completed: true } : {}) }]));

  it('offers on a move to it while it is incomplete, and stops an Acquisition personnel aboard to draw a card', () => {
    const moved = moveShip(at([quark, rom]), 's1', 1);
    expect(offered(moved)).toEqual(['Donatu Corridor Cargo Haul@donatu']);
    const offer = pendingTriggersOf(moved)[0];
    expect(triggerCostCandidates(offer, moved.table, offer.row.useCost![0]).map((c) => c.id)).toEqual(['quark']);
    expect(triggerUseNeedsPick(offer, moved.table)).toBe(true);
    let used: GameAction | undefined;
    const step = triggerUseStepOf(
      offer,
      moved.table,
      { target: offer.target },
      () => {},
      (a) => (used = a),
    );
    expect(step?.cards.map((c) => c.id)).toEqual(['quark']);
    step!.onPay(['quark']);
    // Not Rom, who has no Acquisition.
    expect(gameReducer(moved, { type: 'useTrigger', target: offer.target, ids: ['rom'] })).toBe(moved);
    const taken = send(moved, used!);
    expect(taken.table.missions[1].ships[0].crew?.find((c) => c.id === 'quark')?.stopped).toBe(true);
    expect(taken.table.hand.map((c) => c.id)).toEqual(['d1']);
    expect(lastText(taken)).toBe('Donatu Corridor Cargo Haul: stopped Quark, then drew 1 card');
  });

  it('does not offer when it is complete, with no Acquisition personnel aboard, or for a move away from it', () => {
    expect(offered(moveShip(at([quark], true), 's1', 1))).toEqual([]);
    expect(offered(moveShip(at([rom]), 's1', 1))).toEqual([]);
    expect(offered(moveShip(at([quark]), 's1', 2))).toEqual([]);
  });
});

describe('NX-Prototype (#2153)', () => {
  // "When this ship moves to a non-headquarters mission, you may download a Damage card and place it on this ship."
  const damage = deckCard('dmg', { gametext: 'Damage - This ship is attributes -1.' });
  const start = (from: number) => {
    const nx = real('nx', 'NX-Prototype', { crew: [person('archer', 'Archer')] });
    const slots: Partial<TableState['missions'][number]>[] = [];
    slots[from] = { ships: [nx] };
    return initialGameState(table(slots, { drawDeck: [deckCard('d1'), damage, deckCard('d2')] }));
  };

  it('offers on a move to a non-headquarters mission, and places the downloaded Damage card on this ship', () => {
    const moved = moveShip(start(0), 'nx', 2);
    expect(offered(moved)).toEqual(['NX-Prototype@nx']);
    const taken = send(moved, { type: 'useTrigger', target: pendingTriggersOf(moved)[0].target });
    expect(pendingTriggerOf(taken)?.stage.lead.kind).toBe('download');
    // Not a card that is no Damage card.
    expect(gameReducer(taken, { type: 'effectStep', ids: ['d1'] })).toBe(taken);
    const downloaded = send(taken, { type: 'effectStep', ids: ['dmg'] });
    expect(downloaded.table.missions[2].ships[0].placedOn?.map((c) => c.id)).toEqual(['dmg']);
    expect(downloaded.table.drawDeck.map((c) => c.id).sort()).toEqual(['d1', 'd2']);
    expect(lastText(downloaded)).toContain('NX-Prototype: downloaded Card dmg');
  });

  it('does not offer on a move to a headquarters mission', () => {
    expect(offered(moveShip(start(2), 'nx', 0))).toEqual([]);
  });
});

describe('The Stars Are Made of Latinum (#2153)', () => {
  // "When your ship here moves to a mission in a different quadrant, you may download a Commodity."
  const latinum = real('latinum', 'The Stars Are Made of Latinum');
  const commodity = deckCard('wine', { keywords: 'commodity.' });
  const start = (shipAt: number) => {
    const slots: Partial<TableState['missions'][number]>[] = [{ mission: { ...HQ, placedOn: [latinum] } }];
    slots[shipAt] = { ...slots[shipAt], ships: [ship('s1', 'Trader', [person('quark', 'Quark')])] };
    return initialGameState(table(slots, { drawDeck: [deckCard('d1'), commodity] }));
  };

  it('offers for its ship that leaves its headquarters for a different quadrant, and downloads a Commodity', () => {
    const moved = moveShip(start(0), 's1', 2);
    expect(offered(moved)).toEqual(['The Stars Are Made of Latinum@latinum']);
    const taken = send(moved, { type: 'useTrigger', target: pendingTriggersOf(moved)[0].target });
    const downloaded = send(taken, { type: 'effectStep', ids: ['wine'] });
    expect(downloaded.table.hand.map((c) => c.id)).toEqual(['wine']);
  });

  it('does not offer for a move in the same quadrant, nor for a ship that was not here', () => {
    expect(offered(moveShip(start(0), 's1', 1))).toEqual([]);
    expect(offered(moveShip(start(1), 's1', 2))).toEqual([]);
  });
});
