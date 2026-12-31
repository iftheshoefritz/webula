import { CardInstance, initialTableState, MISSION_SLOTS, MissionSlot, TableState } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { endOfTurnOffered, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { DAMAGE_RULE_ROW, triggerRowsOf } from '../../../lib/triggers';
import { cardData } from '../../fixtures/botFixtureTables';
import { PRACTICE_PLAYABLE_DAMAGED_SHIP, PRACTICE_PLAYABLE_ON_SHIP, PRACTICE_PLAYABLE_SHIP } from '../../../lib/practiceDeck';

// Issue #2188: the end of the turn reaches its offers, the removal of damage at a headquarters, and Tellarite Cargo
// Lane Automated Repair Station. The cards are real rows of the card data; the hand and the deck are invented.

const row = (name: string) => {
  const found = cardData.find((c) => c.originalName === name);
  if (!found) throw new Error(`no card ${name}`);
  return found;
};
const instance = (id: string, name: string, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: row(name),
  face: 'up',
  ...extra,
});
const filler = (id: string): CardInstance => ({
  id,
  card: { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' },
  face: 'down',
});

const EARTH = 'Earth Cradle of the Federation';
const QONOS = "Qo'noS Heart of the Empire";
const MOAB = 'Moab IV Avert Danger';
const TELLARITE = 'Tellarite Cargo Lane Automated Repair Station';
const ENVOY = 'U.S.S. Enterprise-E Federation Envoy';
// A Damage dilemma and a Damage event: "Damage - This ship is attributes -2.", "Damage - This ship is Range -2."
const ELLIPSE = 'Graviton Ellipse';
const PRECISE = 'Precise Attack';

const ship = (id: string, placedOn: CardInstance[]): CardInstance => instance(id, ENVOY, { crew: [], placedOn });

// Earth (0), a headquarters where the Envoy may be played, with a damaged ship; Moab IV (1), no headquarters, with a
// damaged ship; Qo'noS (2), a headquarters where a [Fed] ship may not be played, with a damaged ship; and the
// Tellarite Cargo Lane (3), with a damaged ship, `tellariteDone` completed.
function table(options: { hand?: number; tellariteDone?: boolean; bot?: boolean } = {}): TableState {
  const slots: Partial<MissionSlot>[] = [
    { mission: instance('m0', EARTH), ships: [ship('earth-ship', [instance('ellipse', ELLIPSE), instance('precise', PRECISE)])] },
    { mission: instance('m1', MOAB), ships: [ship('moab-ship', [instance('precise-moab', PRECISE)])] },
    { mission: instance('m2', QONOS), ships: [ship('qonos-ship', [instance('precise-qonos', PRECISE)])] },
    {
      mission: instance('m3', TELLARITE),
      ships: [ship('lane-ship', [instance('precise-lane', PRECISE)])],
      ...(options.tellariteDone ? { completed: true } : {}),
    },
  ];
  return {
    ...initialTableState,
    segment: 'orders',
    turn: 2,
    hand: Array.from({ length: options.hand ?? 3 }, (_, i) => filler(`h${i}`)),
    drawDeck: Array.from({ length: 5 }, (_, i) => filler(`d${i}`)),
    dilemmaPile: [{ ...instance('pile', 'Aggressive Behavior'), face: 'down' }],
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...(options.bot ? { opponent: 'bot' as const } : {}),
  };
}

const dispatch = (game: GameState, action: Parameters<typeof withShuffleOrders>[1]): GameState =>
  gameReducer(game, withShuffleOrders(game.table, action, game.log));
const advance = { type: 'advanceSegment' } as const;
const offersOf = (game: GameState): [string, string][] => pendingTriggersOf(game).map((o) => [o.name, o.target.source]);
const offerFor = (game: GameState, source: string): TriggerOffer => {
  const found = pendingTriggersOf(game).find((o) => o.target.source === source);
  if (!found) throw new Error(`no offer for ${source}`);
  return found;
};
const take = (game: GameState, source: string, card: string): GameState =>
  dispatch(dispatch(game, { type: 'useTrigger', target: offerFor(game, source).target }), { type: 'effectStep', ids: [card] });
const placedOn = (game: GameState, slot: number) => (game.table.missions[slot].ships[0].placedOn ?? []).map((c) => c.id);

describe('the removal of damage at a headquarters (#2188)', () => {
  // "You may remove damage by taking a ship to a headquarters mission where you would be allowed to play that ship. At
  // the end of each of your turns, you may remove one damage card from each such ship." (Rulebook v4, Other Important
  // Rules › Damage, p. 14)
  it('is a rule of the table, which names no card', () => {
    expect(triggerRowsOf('Damage')).toEqual([DAMAGE_RULE_ROW]);
    expect(DAMAGE_RULE_ROW).toMatchObject({
      source: 'damagedShipAtHeadquarters',
      event: { kind: 'turnEnding' },
      may: true,
      steps: [{ kind: 'removeDamage' }],
    });
  });

  it('takes the turn through the discard segment with a hand of 7 or fewer, and offers one removal for the ship at its headquarters', () => {
    const start = initialGameState(table({ hand: 7 }));
    expect(endOfTurnOffered(start)).toBe(true);
    const discard = dispatch(start, advance);
    expect([discard.table.segment, discard.table.turn]).toEqual(['discard', 2]);
    // Not the ship at Moab IV, which is no headquarters, nor the one at Qo'noS, where a [Fed] ship may not be played.
    expect(offersOf(discard)).toEqual([[ENVOY, 'earth-ship']]);
    expect(offerFor(discard, 'earth-ship').row.text).toBe('Remove a damage card from this ship.');
  });

  it('ends the turn from orders when no ship at a headquarters has a Damage card', () => {
    const t = table();
    const bare = { ...t, missions: t.missions.map((m, i) => (i === 0 ? { ...m, ships: [ship('earth-ship', [])] } : m)) };
    const start = initialGameState(bare);
    expect(endOfTurnOffered(start)).toBe(false);
    expect(dispatch(start, advance).table.turn).toBe(3);
  });

  it('puts a Damage event in the discard pile, and is offered only once', () => {
    // "When you remove a damage card, place it in its owner's discard pile." (p. 14)
    const discard = dispatch(initialGameState(table()), advance);
    const used = dispatch(discard, { type: 'useTrigger', target: offerFor(discard, 'earth-ship').target });
    expect(pendingTriggerOf(used)?.stage.lead.kind).toBe('removeDamage');
    const done = dispatch(used, { type: 'effectStep', ids: ['precise'] });
    expect(placedOn(done, 0)).toEqual(['ellipse']);
    expect(done.table.discard.map((c) => c.id)).toEqual(['precise']);
    expect(logEntryText(done.log[done.log.length - 1])).toBe(
      'Damage: removed Precise Attack from U.S.S. Enterprise-E Federation Envoy to the discard pile',
    );
    // "Each of these actions may be performed only once per turn." (Discard Excess Cards, p. 13)
    expect(offersOf(done)).toEqual([]);
    // One undo takes the use and its removal back, and the offer stands again.
    const undone = dispatch(done, { type: 'undo' });
    expect(placedOn(undone, 0)).toEqual(['ellipse', 'precise']);
    expect(offersOf(undone)).toEqual([[ENVOY, 'earth-ship']]);
  });

  it("returns a dilemma face up to the bottom of the dilemma pile, the bot's in a bot game", () => {
    // "Exception: Any dilemma is returned face up to the bottom of its owner's dilemma pile." (p. 14)
    for (const bot of [false, true]) {
      const done = take(dispatch(initialGameState(table({ bot })), advance), 'earth-ship', 'ellipse');
      expect(done.table.dilemmaPile.map((c) => [c.id, c.face])).toEqual([
        ['pile', 'down'],
        ['ellipse', 'up'],
      ]);
      expect(placedOn(done, 0)).toEqual(['precise']);
    }
  });

  it('takes off a Hazardous Materials or a Macrovirus that the bot placed on the ship (#3192)', () => {
    for (const title of ['Hazardous Materials', 'Macrovirus']) {
      const t = table({ bot: true });
      const placed = {
        ...t,
        missions: t.missions.map((m, i) => (i === 0 ? { ...m, ships: [ship('earth-ship', [instance('placed', title)])] } : m)),
      };
      const discard = dispatch(initialGameState(placed), advance);
      expect(offersOf(discard)).toEqual([[ENVOY, 'earth-ship']]);
      const done = take(discard, 'earth-ship', 'placed');
      expect(placedOn(done, 0)).toEqual([]);
      expect(done.table.dilemmaPile.map((c) => c.id)).toEqual(['pile', 'placed']);
    }
  });

  it('is skipped like any optional offer, and the turn ends with it unused', () => {
    const discard = dispatch(initialGameState(table()), advance);
    const skipped = dispatch(discard, { type: 'skipTrigger', target: offerFor(discard, 'earth-ship').target });
    expect(offersOf(skipped)).toEqual([]);
    expect(logEntryText(skipped.log[skipped.log.length - 1])).toBe('Skipped Damage');
    const next = dispatch(discard, advance);
    expect([next.table.segment, next.table.turn]).toEqual(['playAndDraw', 3]);
  });
});

describe('Tellarite Cargo Lane Automated Repair Station (#2188)', () => {
  it('offers its removal only while the mission is complete and a ship here has a Damage card', () => {
    expect(offersOf(dispatch(initialGameState(table()), advance)).map(([, source]) => source)).toEqual(['earth-ship']);
    const done = dispatch(initialGameState(table({ tellariteDone: true })), advance);
    expect(offersOf(done)).toEqual([
      [TELLARITE, 'm3'],
      [ENVOY, 'earth-ship'],
    ]);
    // A bare ship row: no removal to make.
    const t = table({ tellariteDone: true });
    const bare = { ...t, missions: t.missions.map((m, i) => (i === 3 ? { ...m, ships: [ship('lane-ship', [])] } : m)) };
    expect(offersOf(dispatch(initialGameState(bare), advance)).map(([, source]) => source)).toEqual(['earth-ship']);
  });

  it('removes a Damage card from one of the ships here', () => {
    const discard = dispatch(initialGameState(table({ tellariteDone: true })), advance);
    const done = take(discard, 'm3', 'precise-lane');
    expect(placedOn(done, 3)).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['precise-lane']);
    // A card on a ship at another mission is not one of its picks.
    const used = dispatch(discard, { type: 'useTrigger', target: offerFor(discard, 'm3').target });
    expect(dispatch(used, { type: 'effectStep', ids: ['precise'] })).toBe(used);
  });

  // "Next, you may complete any actions that happen "at the end of each of your turns." Each of these actions may be
  // performed only once per turn. You may perform them in any order." (Discard Excess Cards, p. 13)
  it('and the rule are each taken once, in either order', () => {
    const discard = dispatch(initialGameState(table({ tellariteDone: true })), advance);
    for (const [first, firstCard, second, secondCard] of [
      ['m3', 'precise-lane', 'earth-ship', 'precise'],
      ['earth-ship', 'precise', 'm3', 'precise-lane'],
    ]) {
      const once = take(discard, first, firstCard);
      expect(offersOf(once).map(([, source]) => source)).toEqual([second]);
      const both = take(once, second, secondCard);
      expect(offersOf(both)).toEqual([]);
      expect(both.table.discard.map((c) => c.id).sort()).toEqual(['precise', 'precise-lane']);
    }
  });
});

describe('the damaged ships of ?fixture=playable (#2188)', () => {
  it('put the Damage chip on the ship at Earth and not on Haakona', () => {
    const t = table();
    const fixture = {
      ...t,
      missions: t.missions.map((m, i) =>
        i === 0
          ? {
              ...m,
              ships: [instance('earth-ship', PRACTICE_PLAYABLE_DAMAGED_SHIP, { crew: [], placedOn: [instance('ellipse', ELLIPSE)] })],
            }
          : i === 1
            ? {
                ...m,
                ships: [
                  instance('moab-ship', PRACTICE_PLAYABLE_SHIP, {
                    crew: [],
                    placedOn: [instance('precise', PRACTICE_PLAYABLE_ON_SHIP[0])],
                  }),
                ],
              }
            : { ...m, ships: [] },
      ),
    };
    const discard = dispatch(initialGameState(fixture), advance);
    expect(offersOf(discard)).toEqual([[PRACTICE_PLAYABLE_DAMAGED_SHIP, 'earth-ship']]);
  });
});
