import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { moveSpanTotal, rangeUsedDisplay, shipRangesOnTable } from '../../../app/decks/practice/shipRange';
import { CardInstance, initialTableState, MISSION_SLOTS, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import { cardData } from '../../fixtures/modifierTables';

// The "about to move" Range and span cards (#2154, part B of #2091), each with its real card from the card data:
// a row of the moving ship, of a mission of the move, of a personnel aboard or of a mission card of the player's
// slots, read by `spanOf` as the move adds it up. Rulebook v4, "2. Execute Orders" › "Order – Move a Ship", p. 10
// gives the Range a move needs: the span total of the two missions, and 2 more between quadrants. Every other card
// here is invented.

let next = 0;
const instance = (card: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id: `card-${++next}`,
  card,
  face: 'up',
  ...extra,
});
const real = (originalName: string, extra: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === originalName);
  if (!row) throw new Error(`no card ${originalName}`);
  return instance(row, extra);
};
const invented = (originalName: string, type: string, fields: Record<string, string> = {}, extra: Partial<CardInstance> = {}) =>
  instance({ name: originalName.toLowerCase(), originalName, type, imagefile: 'x', ...fields }, extra);
const mission = (name: string, fields: { quadrant?: string; span?: string; missiontype?: string; keywords?: string } = {}) =>
  invented(name, 'mission', { quadrant: 'a', span: '2', missiontype: 'p', keywords: '', ...fields });
const ship = (name = 'Invented Ship', fields: Record<string, string> = {}, crew?: CardInstance[]) =>
  invented(name, 'ship', { range: '9', affiliation: 'federation', ...fields }, crew ? { crew } : {});
const personnel = (name = 'Invented Officer', extra: Partial<CardInstance> = {}) =>
  invented(name, 'personnel', { affiliation: 'federation' }, extra);

const slotsOf = (slots: Partial<MissionSlot>[]): MissionSlot[] =>
  Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] }));

// The span total of a move of `s`, standing at slot 0, to slot 1, and the same with the card text off.
const totals = (slots: Partial<MissionSlot>[], s: CardInstance, from = 0, to = 1) => {
  const missions = slotsOf(slots.map((slot, i) => (i === from ? { ...slot, ships: [s, ...(slot.ships ?? [])] } : slot)));
  return [moveSpanTotal(missions, from, to, s), moveSpanTotal(missions, from, to, s, [], false)];
};

const badlands = (name = 'Badlands Mission') => mission(name, { keywords: 'region: badlands.' });
const bajor = (name = 'Bajor Mission', quadrant = 'a') => mission(name, { quadrant, keywords: 'region: bajor system.' });
const plain = (name = 'Plain Mission', quadrant = 'a') => mission(name, { quadrant });
const headquarters = (name = 'Invented Headquarters') => mission(name, { missiontype: 'h' });

describe('the "about to move" rows of a moving ship (#2154)', () => {
  it('Xhosa: "When this ship is about to move between a {Region: Badlands} mission and a non-Region: Badlands mission, subtract 1 from the Range required."', () => {
    expect(totals([{ mission: badlands() }, { mission: plain() }], real('Xhosa'))).toEqual([3, 4]);
    expect(totals([{ mission: plain() }, { mission: badlands() }], real('Xhosa'))).toEqual([3, 4]);
    expect(totals([{ mission: plain() }, { mission: plain('Other') }], real('Xhosa'))).toEqual([4, 4]);
    // Two Badlands missions share a Region: 2 off, and no subtraction.
    expect(totals([{ mission: badlands() }, { mission: badlands('Other') }], real('Xhosa'))).toEqual([2, 2]);
  });

  it('Xhosa Sponsored Transport: "While this ship is about to move between a Region: Bajor System mission and a non-Region: Bajor System mission, subtract 1 from the Range required."', () => {
    const s = () => real('Xhosa Sponsored Transport');
    expect(totals([{ mission: bajor() }, { mission: plain() }], s())).toEqual([3, 4]);
    expect(totals([{ mission: plain() }, { mission: plain('Other') }], s())).toEqual([4, 4]);
    expect(totals([{ mission: badlands() }, { mission: plain() }], s())).toEqual([4, 4]);
  });

  it.each(['U.S.S. Rio Grande Built to Last', 'U.S.S. Yangtzee Kiang Modified Transport'])(
    '%s: "When this ship is about to move between your headquarters (mission) and a non-headquarters mission, subtract 1 from the Range required."',
    (name) => {
      expect(totals([{ mission: headquarters() }, { mission: plain() }], real(name))).toEqual([3, 4]);
      expect(totals([{ mission: plain() }, { mission: headquarters() }], real(name))).toEqual([3, 4]);
      expect(totals([{ mission: plain() }, { mission: plain('Other') }], real(name))).toEqual([4, 4]);
    },
  );

  it('U.S.S. Rio Grande keeps its Range rows: "While your Engineer is aboard, this ship is Range +1."', () => {
    const rio = real('U.S.S. Rio Grande Built to Last', { crew: [invented('Invented Engineer', 'personnel', { skills: 'engineer' })] });
    const missions = slotsOf([{ mission: plain(), ships: [rio] }]);
    expect(shipRangesOnTable({ ...initialTableState, missions }, { [rio.id]: 0 })[rio.id]).toBe(Number(rio.card!.range) + 1);
  });

  it(`U.S.S. Enterprise Earth's Savior: "When this ship is about to move between Earth and another mission, subtract 1 from the Range required."`, () => {
    const s = () => real("U.S.S. Enterprise Earth's Savior");
    expect(totals([{ mission: real("Earth Humanity's Home") }, { mission: plain() }], s())).toEqual([3, 4]);
    expect(totals([{ mission: plain() }, { mission: real('Earth Stop First Contact') }], s())).toEqual([3, 4]);
    expect(totals([{ mission: plain() }, { mission: plain('Other') }], s())).toEqual([4, 4]);
  });

  it('Shuttlepod One: "When this ship is about to move to or from a mission where you have a [SF] ship, subtract 2 from the Range required."', () => {
    const sf = () => ship('Invented Starfleet Ship', { affiliation: 'starfleet' });
    expect(totals([{ mission: plain() }, { mission: plain('Other'), ships: [sf()] }], real('Shuttlepod One Reliable Transport'))).toEqual([
      2, 4,
    ]);
    expect(totals([{ mission: plain(), ships: [sf()] }, { mission: plain('Other') }], real('Shuttlepod One Reliable Transport'))).toEqual([
      2, 4,
    ]);
    // Itself, a [SF] ship at the mission it leaves, does not count; nor does a ship of another affiliation.
    expect(totals([{ mission: plain() }, { mission: plain('Other'), ships: [ship()] }], real('Shuttlepod One Reliable Transport'))).toEqual(
      [4, 4],
    );
  });
});

describe('the "about to move" rows of a mission (#2154)', () => {
  it('Roganil Nebula: "When a ship is about to move between this mission and another [DQ] mission, subtract 1 from the Range required."', () => {
    const roganil = () => real('Roganil Nebula Collect Omicron Particles');
    expect(totals([{ mission: roganil() }, { mission: plain('Delta', 'd') }], ship())).toEqual([5, 6]);
    expect(totals([{ mission: plain('Delta', 'd') }, { mission: roganil() }], ship())).toEqual([5, 6]);
    expect(totals([{ mission: roganil() }, { mission: plain('Alpha', 'a') }], ship())).toEqual([8, 8]);
  });

  it('Kovalaan Nebula: "When your ship is about to move to your Region: Delphic Expanse mission, if this mission is complete, subtract 1 from the Range required."', () => {
    const delphic = () => mission('Delphic Mission', { keywords: 'region: delphic expanse.' });
    const kovalaan = (completed: boolean) => ({ mission: real('Kovalaan Nebula Navigate Xindi Corridor'), completed });
    expect(totals([{ mission: plain() }, { mission: delphic() }, kovalaan(true)], ship())).toEqual([3, 4]);
    expect(totals([{ mission: plain() }, { mission: delphic() }, kovalaan(false)], ship())).toEqual([4, 4]);
    // From a Delphic Expanse mission to another is not to one.
    expect(totals([{ mission: delphic() }, { mission: plain() }, kovalaan(true)], ship())).toEqual([4, 4]);
    // To Kovalaan itself, complete.
    expect(totals([{ mission: plain() }, kovalaan(true)], ship())).toEqual([4, 5]);
  });

  it('Wormhole Terminus: "When a ship is about to move between this mission and a Region: Bajor System mission, do not add 2 to the span total of those missions."', () => {
    const terminus = () => real('Wormhole Terminus Protect Wormhole');
    expect(totals([{ mission: terminus() }, { mission: bajor() }], ship())).toEqual([5, 7]);
    expect(totals([{ mission: bajor() }, { mission: terminus() }], ship())).toEqual([5, 7]);
    expect(totals([{ mission: terminus() }, { mission: plain() }], ship())).toEqual([7, 7]);
  });

  it('Barzan Wormhole Preliminary Incursion: "When a ship is about to move between this mission and a non-[AQ] mission, do not add 2 to the span total of those missions."', () => {
    const barzan = () => real('Barzan Wormhole Preliminary Incursion');
    expect(totals([{ mission: barzan() }, { mission: plain('Gamma', 'g') }], ship())).toEqual([5, 7]);
    expect(totals([{ mission: plain('Delta', 'd') }, { mission: barzan() }], ship())).toEqual([5, 7]);
    expect(totals([{ mission: barzan() }, { mission: plain() }], ship())).toEqual([5, 5]);
  });
});

describe('the "about to move" rows of a personnel aboard (#2154)', () => {
  it('Hikaru Sulu Loyal Captain: "When your ship this personnel is aboard is about to move to a mission where you command a ship, subtract 2 from the Range required."', () => {
    const crewed = (stopped = false) => ship('Invented Ship', {}, [real('Hikaru Sulu Loyal Captain', stopped ? { stopped: true } : {})]);
    expect(totals([{ mission: plain() }, { mission: plain('Other'), ships: [ship('Waiting')] }], crewed())).toEqual([2, 4]);
    expect(totals([{ mission: plain() }, { mission: plain('Other') }], crewed())).toEqual([4, 4]);
    // From a mission where another ship stands is not to one.
    expect(totals([{ mission: plain(), ships: [ship('Left Behind')] }, { mission: plain('Other') }], crewed())).toEqual([4, 4]);
    // A stopped personnel's text applies nowhere (Glossary › "stopped", p. 20).
    expect(totals([{ mission: plain() }, { mission: plain('Other'), ships: [ship('Waiting')] }], crewed(true))).toEqual([4, 4]);
  });

  it('Hawk Conn Officer: "When the [TNG] ship this personnel is aboard is about to move between your {[HQ] Earth} and a non-Region: Sector 001 mission, if all of your non-headquarters missions are in the same region, subtract 2 from the Range required."', () => {
    const tng = () => ship('Invented TNG Ship', { icons: '[tng]' }, [real('Hawk Conn Officer')]);
    const earth = () => ({ mission: real("Earth Humanity's Home") });
    const delphic = (name: string) => ({ mission: mission(name, { keywords: 'region: delphic expanse.' }) });
    // Earth, span 2, to a Delphic Expanse mission, span 2: 4, less 2.
    expect(totals([earth(), delphic('One'), delphic('Two')], tng())).toEqual([2, 4]);
    expect(totals([delphic('One'), earth(), delphic('Two')], tng())).toEqual([2, 4]);
    // Not every non-headquarters mission in one Region.
    expect(totals([earth(), delphic('One'), { mission: badlands() }], tng())).toEqual([4, 4]);
    // Not a [TNG] ship.
    expect(totals([earth(), delphic('One')], ship('Invented Ship', {}, [real('Hawk Conn Officer')]))).toEqual([4, 4]);
    // Not from Earth.
    expect(totals([{ mission: headquarters() }, delphic('One')], tng())).toEqual([4, 4]);
  });
});

describe('a move with no "about to move" row (#2154)', () => {
  it('reads as before: the printed spans and the rules of the game', () => {
    expect(totals([{ mission: plain() }, { mission: plain('Gamma', 'g') }], ship())).toEqual([6, 6]);
    expect(totals([{ mission: headquarters() }, { mission: plain() }], ship('Invented Ship', {}, [personnel()]))).toEqual([4, 4]);
  });
});

describe('the log and the Range pill follow the reduced span (#2154)', () => {
  it('logs the range a move of Xhosa used, and the pill shows what is left', () => {
    const xhosa = real('Xhosa');
    const table: TableState = {
      ...initialTableState,
      missions: slotsOf([
        {
          mission: invented('Badlands Mission', 'mission', { quadrant: 'a', span: '2', missiontype: 'p', keywords: 'region: badlands.' }),
          ships: [xhosa],
        },
        { mission: invented('Plain Mission', 'mission', { quadrant: 'a', span: '2', missiontype: 'p' }) },
      ]),
    };
    const game = gameReducer(initialGameState(table), {
      type: 'move',
      id: xhosa.id,
      to: { zone: 'shipRow', missionIndex: 1 },
      cardText: true,
    });
    const range = Number(xhosa.card!.range);
    const last = (log: RecordEntry[]) => logEntryText(log[log.length - 1]);
    expect(game.table.rangeUsed).toEqual({ [xhosa.id]: 3 });
    expect(last(game.log)).toBe(`Moved Xhosa from Badlands Mission to Plain Mission (used range 3, ${range - 3} left)`);
    const pill = rangeUsedDisplay(xhosa, game.table.rangeUsed, shipRangesOnTable(game.table, game.table.rangeUsed));
    expect(pill?.left).toBe(range - 3);
  });
});

// (#2957) The two ships of 8a-2: a completed planet mission left, and a space mission at either end once each turn.
describe('the "about to move" rows of #2957', () => {
  const space = (name = 'Space Mission') => mission(name, { missiontype: 's' });

  it('U.S.S. Enterprise Superior Starship: "When this ship is about to move from your completed planet mission, subtract 2 from the Range required."', () => {
    const s = () => real('U.S.S. Enterprise Superior Starship');
    expect(totals([{ mission: plain(), completed: true }, { mission: plain('Other') }], s())).toEqual([2, 4]);
    // Not completed; to a completed planet mission, not from one; from a completed space mission.
    expect(totals([{ mission: plain() }, { mission: plain('Other') }], s())).toEqual([4, 4]);
    expect(totals([{ mission: plain() }, { mission: plain('Other'), completed: true }], s())).toEqual([4, 4]);
    expect(totals([{ mission: space(), completed: true }, { mission: plain() }], s())).toEqual([4, 4]);
  });

  const TWO = 'Shuttlepod Two Landing Craft';
  it('Shuttlepod Two: "When this ship is about to move to or from your space mission, subtract 3 from the Range required."', () => {
    expect(totals([{ mission: space() }, { mission: plain() }], real(TWO))).toEqual([1, 4]);
    expect(totals([{ mission: plain() }, { mission: space() }], real(TWO))).toEqual([1, 4]);
    // Between two planet missions, and a floor of 0 between two of span 1.
    expect(totals([{ mission: plain() }, { mission: plain('Other') }], real(TWO))).toEqual([4, 4]);
    expect(totals([{ mission: mission('A', { missiontype: 's', span: '1' }) }, { mission: plain('B') }], real(TWO))).toEqual([0, 3]);
  });

  it('Shuttlepod Two: "You may do this only once each turn." The first move records it; the next pays the full span, until the next turn', () => {
    const pod = real(TWO);
    const table: TableState = {
      ...initialTableState,
      missions: slotsOf([{ mission: space(), ships: [pod] }, { mission: plain() }, { mission: space('Second Space') }]),
    };
    const move = (missionIndex: number) => ({
      type: 'move' as const,
      id: pod.id,
      to: { zone: 'shipRow' as const, missionIndex },
      cardText: true,
    });
    const first = gameReducer(initialGameState(table), move(1));
    expect(first.table.rangeUsed).toEqual({ [pod.id]: 1 });
    expect(first.table.spanOnce).toHaveLength(1);
    const second = gameReducer(first, move(2));
    expect(second.table.rangeUsed).toEqual({ [pod.id]: 1 + 4 });
    expect(second.table.spanOnce).toEqual(first.table.spanOnce);
    // A new turn: the reduction applies again.
    const turned = gameReducer(second, { type: 'nextTurn' });
    expect(turned.table.spanOnce).toBeUndefined();
    expect(gameReducer(turned, move(1)).table.rangeUsed).toEqual({ [pod.id]: 1 });
  });

  it('Shuttlepod Two: a move that the row does not reduce does not use the once', () => {
    const pod = real(TWO);
    const table: TableState = {
      ...initialTableState,
      missions: slotsOf([{ mission: plain(), ships: [pod] }, { mission: plain('Other') }, { mission: space() }]),
    };
    const move = (missionIndex: number) => ({
      type: 'move' as const,
      id: pod.id,
      to: { zone: 'shipRow' as const, missionIndex },
      cardText: true,
    });
    const first = gameReducer(initialGameState(table), move(1));
    expect(first.table.spanOnce).toBeUndefined();
    expect(gameReducer(first, move(2)).table.rangeUsed).toEqual({ [pod.id]: 4 + 1 });
  });
});
