import { initialTableState, tableReducer, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { isRecordEntry, isPlayEffectRecord } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { chooseAffiliationOptions } from '../../../app/decks/practice/orders';
import { affiliationOf, inPlayRowOf } from '../../../app/decks/practice/keptAffiliation';
import { costFactsOf } from '../../../app/decks/practice/costFacts';
import { placeTableOf } from '../../../app/decks/practice/playPlaces';
import { personnelCandidateGroups, exchangeMatches } from '../../../app/decks/practice/personnelChoice';
import { scoreHolds } from '../../../app/decks/practice/completionEffects';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import { hasAffiliation } from '../../../lib/modifiers/words';
import { personnel } from '../../../lib/tableView';
import { orderModelsOf } from '../../../lib/orderModels';
import type { DeckList } from '../../../types';

// Issue #2025: a kept change of affiliation, Mitena Haro Planted Observer's order "If you command three personnel of
// the same affiliation, this personnel becomes that affiliation. This effect lasts until this order is executed
// again." Invented personnel, under the title of her order.

const row = (name: string, affiliation: string, extra: Record<string, unknown> = {}) => ({
  collectorsinfo: name,
  imagefile: name,
  type: 'personnel',
  name: name.toLowerCase(),
  originalName: name,
  cost: '2',
  affiliation,
  ...extra,
});
const person = (id: string, name: string, affiliation: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: row(name, affiliation),
  face: 'up',
  ...extra,
});

const MITENA = person('mitena', 'Mitena Haro Planted Observer', 'non-aligned');
const bajorans = () => [
  person('b1', 'Invented Vedek', 'bajoran'),
  person('b2', 'Invented Militia', 'bajoran'),
  person('b3', 'Invented Ranjen', 'bajoran'),
];
const borg = () => [person('g1', 'Invented Drone', 'borg'), person('g2', 'Invented Vinculum', 'borg')];

// Slot 0 holds the away team, slot 1 a ship with `crew`; the brig holds `brig`.
function table(awayTeam: CardInstance[], opts: { crew?: CardInstance[]; brig?: CardInstance[] } = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    brig: opts.brig ?? [],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission:
        i < 2
          ? {
              id: `m${i}`,
              face: 'up' as const,
              card: {
                type: 'mission',
                name: `mission ${i}`,
                originalName: `Mission ${i}`,
                missiontype: i ? 's' : 'p',
                collectorsinfo: `m${i}`,
                imagefile: `m${i}`,
              },
            }
          : null,
      ships:
        i === 1
          ? [{ id: 'ship', face: 'up' as const, card: row('Invented Runabout', 'bajoran', { type: 'ship' }), crew: opts.crew ?? [] }]
          : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);
const keptOf = (t: TableState, id = 'mitena') =>
  [...t.missions.flatMap((s) => [...s.awayTeam, ...s.ships.flatMap((ship) => ship.crew ?? [])]), ...t.hand, ...t.discard].find(
    (c) => c.id === id,
  )?.keptAffiliation;
const becomes = (game: GameState, affiliation?: string) =>
  dispatch(dispatch(game, { type: 'useOrder', id: 'mitena', order: 0 }), { type: 'effectStep', ...(affiliation ? { affiliation } : {}) });

// The selector of Mitena's `chooseValue` (#2330).
const THREE = { kind: 'affiliation', min: 3 } as const;

describe('Mitena Haro Planted Observer has the order (#2025)', () => {
  it('has one order, with no cost, whose step keeps an affiliation of three commanded personnel', () => {
    expect(orderModelsOf('Mitena Haro Planted Observer').map((m) => [m.index, m.cost, m.steps])).toEqual([
      [0, [], [{ kind: 'chooseValue', of: THREE }]],
    ]);
  });
});

describe('the affiliations the step offers (#2025)', () => {
  it('offers an affiliation of three unstopped personnel the player commands, crews too, and not one of two', () => {
    expect(chooseAffiliationOptions(table([MITENA, ...bajorans(), ...borg()]), THREE)).toEqual(['bajoran']);
    // Two Bajorans in the away team and one in a crew are three.
    const [b1, b2, b3] = bajorans();
    expect(chooseAffiliationOptions(table([MITENA, b1, b2], { crew: [b3] }), THREE)).toEqual(['bajoran']);
  });

  it('does not count a stopped personnel nor one in the brig', () => {
    const [b1, b2, b3] = bajorans();
    expect(chooseAffiliationOptions(table([MITENA, b1, b2, { ...b3, stopped: true }]), THREE)).toEqual([]);
    expect(chooseAffiliationOptions(table([MITENA, b1, b2], { brig: [b3] }), THREE)).toEqual([]);
  });

  it('counts her own kept affiliation', () => {
    const [b1, b2] = bajorans();
    expect(chooseAffiliationOptions(table([{ ...MITENA, keptAffiliation: 'bajoran' }, b1, b2]), THREE)).toEqual(['bajoran']);
    // Three Non-Aligned: Mitena printed, and two more.
    const na = [person('n1', 'Invented Trader', 'non-aligned'), person('n2', 'Invented Smuggler', 'non-aligned')];
    expect(chooseAffiliationOptions(table([MITENA, ...na]), THREE)).toEqual(['non-aligned']);
  });
});

describe('the order keeps the affiliation on her card (#2025)', () => {
  const start = () => initialGameState(table([MITENA, ...bajorans(), ...borg(), person('g3', 'Invented Cube Drone', 'borg')]));

  it('keeps the pick, logs it, and one undo takes back the use', () => {
    const game = start();
    expect(availableOrdersOf(game).map((o) => o.name)).toEqual(['Mitena Haro Planted Observer']);
    const used = dispatch(game, { type: 'useOrder', id: 'mitena', order: 0 });
    expect(pendingOrderOf(used)?.stage.lead.kind).toBe('chooseValue');
    // A pick outside the candidates, or none while some qualify, changes nothing.
    expect(dispatch(used, { type: 'effectStep', affiliation: 'romulan' })).toBe(used);
    expect(dispatch(used, { type: 'effectStep' })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', affiliation: 'bajoran' });
    expect(keptOf(done.table)).toBe('bajoran');
    expect(pendingOrderOf(done)).toBeNull();
    expect(done.log).toHaveLength(1);
    expect(lastText(done)).toBe("Used Mitena Haro Planted Observer's order: Mitena Haro Planted Observer became Bajoran");
    const undone = dispatch(done, { type: 'undo' });
    expect(undone.table).toBe(game.table);
    expect(undone.log).toEqual([]);
  });

  it('replaces the pick on a second execution, and a use with none to pick ends it', () => {
    const once = becomes(start(), 'bajoran');
    const twice = becomes(once, 'borg');
    expect(keptOf(twice.table)).toBe('borg');
    expect(lastText(twice)).toBe("Used Mitena Haro Planted Observer's order: Mitena Haro Planted Observer became Borg");
    // With no three of one affiliation, the step takes no pick, and she is Non-Aligned again.
    const alone = initialGameState({ ...table([{ ...MITENA, keptAffiliation: 'bajoran' }]) });
    const used = dispatch(alone, { type: 'useOrder', id: 'mitena', order: 0 });
    expect(dispatch(used, { type: 'effectStep', affiliation: 'bajoran' })).toBe(used);
    const cleared = dispatch(used, { type: 'effectStep' });
    expect(keptOf(cleared.table)).toBeUndefined();
    expect(lastText(cleared)).toBe("Used Mitena Haro Planted Observer's order: Mitena Haro Planted Observer became no other affiliation");
  });

  it('a restored log with the new record validates', () => {
    const done = becomes(start(), 'bajoran');
    const restored = JSON.parse(JSON.stringify(done.log[0]));
    expect(isRecordEntry(restored)).toBe(true);
    expect(logEntryText(restored)).toBe(lastText(done));
    expect(isPlayEffectRecord(restored.effect)).toBe(true);
    expect(isPlayEffectRecord({ ...restored.effect, steps: [{ step: 'affiliation', card: '' }] })).toBe(false);
    expect(isPlayEffectRecord({ ...restored.effect, steps: [{ step: 'affiliation', card: 'Mitena', affiliation: 3 }] })).toBe(false);
  });
});

describe('every reader of a card in play sees the kept affiliation (#2025)', () => {
  const kept = { ...MITENA, keptAffiliation: 'bajoran' };

  it('the accessor gives the printed row with the kept affiliation, and the printed row is unchanged', () => {
    expect(inPlayRowOf(kept).affiliation).toBe('bajoran');
    expect(kept.card.affiliation).toBe('non-aligned');
    expect(affiliationOf(MITENA)).toBe('non-aligned');
    expect(inPlayRowOf(MITENA)).toBe(MITENA.card);
  });

  it('the table view: its selectors and hasAffiliation', () => {
    const view = tableViewOf(table([kept]));
    const her = view.missions[0].awayTeam[0];
    expect(her.affiliation).toBe('bajoran');
    expect(hasAffiliation(her, 'bajoran')).toBe(true);
    expect(hasAffiliation(her, 'non-aligned')).toBe(false);
    expect(personnel(view, { affiliation: 'bajoran', unstopped: true }).map((c) => c.id)).toEqual(['mitena']);
  });

  it('the cost facts', () => {
    expect(costFactsOf(table([kept])).commanded.map((c) => c.affiliation)).toEqual(['bajoran']);
  });

  it('the play places', () => {
    expect(placeTableOf(table([kept])).slots[0].awayTeam[0].affiliation).toBe('bajoran');
    expect(placeTableOf(table([], { crew: [kept] })).slots[1].ships[0].crew[0].affiliation).toBe('bajoran');
  });

  it('a completion condition: every personnel here of one affiliation', () => {
    const effect = { kind: 'score', points: 5, condition: { kind: 'hereOneAffiliation' } } as unknown as Parameters<typeof scoreHolds>[2];
    expect(scoreHolds(table([MITENA, ...bajorans()]), 0, effect)).toBe(false);
    expect(scoreHolds(table([kept, ...bajorans()]), 0, effect)).toBe(true);
  });

  it('the personnel choices and the exchange', () => {
    expect(personnelCandidateGroups(table([kept]))[0].cards[0].affiliation).toBe('bajoran');
    expect(exchangeMatches(bajorans()[0], kept)).toBe(true);
    expect(exchangeMatches(bajorans()[0], MITENA)).toBe(false);
  });

  it("the attempt's personnel", () => {
    expect(pileTableInputOf(table([kept]), 0).cards.find((c) => c.id === 'mitena')?.card?.affiliation).toBe('bajoran');
  });
});

describe('the kept affiliation lasts while she stays in play (#2025)', () => {
  const kept = { ...MITENA, keptAffiliation: 'bajoran' };

  it('a beam to a crew keeps it', () => {
    const beamed = tableReducer(table([kept]), { type: 'move', id: 'mitena', to: { zone: 'crew', shipId: 'ship' } });
    expect(beamed.missions[1].ships[0].crew?.map((c) => c.id)).toEqual(['mitena']);
    expect(keptOf(beamed)).toBe('bajoran');
  });

  it('a move to the hand or the discard pile ends it', () => {
    expect(keptOf(tableReducer(table([kept]), { type: 'move', id: 'mitena', to: 'hand' }))).toBeUndefined();
    expect(keptOf(tableReducer(table([kept]), { type: 'move', id: 'mitena', to: 'discard' }))).toBeUndefined();
  });

  it('a ship that leaves play takes her out of play with its crew, and ends it', () => {
    const moved = tableReducer(table([], { crew: [kept] }), { type: 'move', id: 'ship', to: 'discard' });
    expect(moved.discard.map((c) => c.id)).toContain('mitena');
    expect(keptOf(moved)).toBeUndefined();
  });
});

describe('a save keeps the kept affiliation (#2025)', () => {
  it('restores it, and drops a value it cannot read', () => {
    const deck: DeckList = { mitena: { count: 1, row: MITENA.card }, mission0: { count: 1, row: table([]).missions[0].mission!.card } };
    const base: TableState = {
      ...table([]),
      missions: table([]).missions.map((s, i) => ({ ...s, ships: [], mission: i === 0 ? s.mission : null })),
    };
    const withHer = (c: CardInstance): TableState => ({
      ...base,
      missions: base.missions.map((s, i) => (i === 0 ? { ...s, awayTeam: [c] } : s)),
    });
    const saved = toSavedGame(withHer({ ...MITENA, keptAffiliation: 'bajoran' }), deck, 'builder');
    expect(keptOf(fromSavedGame(JSON.stringify(saved), deck)!.table)).toBe('bajoran');
    const bad = JSON.parse(JSON.stringify(saved));
    bad.table.missions[0].awayTeam[0].keptAffiliation = 42;
    expect(keptOf(fromSavedGame(JSON.stringify(bad), deck)!.table)).toBeUndefined();
  });
});
