// Issue #2974 (10c-1 of #2844): a removal, a prevented stop, a gained skill.
//
// Karyn Archer Displaced Descendant: "When this personnel is removed from the game, each of your [SF] personnel are
// attributes +2 until the end of the turn."
// Gabriel Bell American Hero: "When this personnel is about to be stopped or killed by a dilemma, you may place him in
// his owner's discard pile instead to make each of your personnel who costs 2 attributes +1 until the end of the turn."
// Synergy Drone: "When this personnel gains a skill he does not already have, he is attributes +1 until the end of the
// turn (limit +4)."
//
// The personnel beside the real cards are invented, on Anneli's row; the stop, the kill and the removal are invented
// dilemma models under a real title, as in `pendingBrigRemovalReturn8c2.test.ts`.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  findInstanceAnywhere,
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import type { TimedChange } from '../../../lib/modifiers/model';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KARYN = 'Karyn Archer Displaced Descendant';
const BELL = 'Gabriel Bell American Hero';
const DRONE = 'Synergy Drone';

const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
// Each acts on the last unstopped personnel of the group.
const last = (s: PlayState) => {
  const u = s.unstopped();
  return [u[u.length - 1]];
};
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.stop(last(s));
});
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.kill(last(s));
});
const removes = dilemmaList();
removes.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.removeFromGame(last(s));
});
const realModel = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(realModel));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, [DS9], not unique, no keyword).
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const SF = invented('Invented Starfleet', { affiliation: 'starfleet', cost: '3' });
const COMMON = invented('Invented Common', { affiliation: 'bajoran', cost: '3' });
const COSTS_2 = invented('Invented Two', { affiliation: 'bajoran', cost: '2' });

const TEXT = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

const allOf = (t: TableState): CardInstance[] =>
  t.missions.flatMap((slot) => [...slot.awayTeam, ...slot.ships.flatMap((sh) => sh.crew ?? [])]);
const flipOf = (table: TableState) =>
  ({
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  }) as never;
// The revealed dilemma with `crew` as the attempting crew, the last one its subject.
const deal = (model: unknown, crew: object[]): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew });
  return { ...initialGameState(table), log: [flipOf(table)] };
};
const idOf = (s: GameState, name: string) => allOf(s.table).find((c) => c.card?.originalName === name)!.id;
const aboutToOffer = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const pendingOffer = (s: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
// The turn's changes on the card `id`.
const turnTimedOn = (t: TableState, id: string) => (t.turnTimed ?? []).filter((c) => c.targetId === id);
const nextTurn = (t: TableState) => tableReducer(tableReducer(t, { type: 'endAttempt' }), { type: 'nextTurn' });

describe('the definitions (#2974)', () => {
  it.each([KARYN, BELL, DRONE])('%s: its ability quotes the whole card text', (title) => {
    expect(TEXT(title).toLowerCase()).toBe(String(rowNamed(title).gametext).trim().toLowerCase());
  });

  it('Karyn Archer and Synergy Drone are mandatory responses; Gabriel Bell is an optional prevent of his own stop or kill', () => {
    expect(cardDefinitionOf(KARYN)!.abilities[0]).toMatchObject({ opens: { when: 'cards.removedFromGame' } });
    expect(triggerRowsOf(KARYN)[0]).toMatchObject({ may: false, source: 'self', event: { kind: 'removedFromGame', self: true } });
    expect(cardDefinitionOf(BELL)!.abilities[0]).toMatchObject({ opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(BELL)[0]).toMatchObject({
      may: true,
      useCost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'discardPile' } }],
      event: { kind: 'aboutTo', self: true },
    });
    expect(triggerRowsOf(DRONE)[0]).toMatchObject({ may: false, event: { kind: 'skillGained', self: true } });
  });
});

describe('Karyn Archer Displaced Descendant (#2974)', () => {
  it('removed from the game by a dilemma, makes each of your [SF] personnel attributes +2 until the end of the turn', () => {
    const s = pressAll(deal(removes.models[0], [SF, COMMON, rowNamed(KARYN)]));
    expect(s.table.discard.find((c) => c.card?.originalName === KARYN)?.removedFromGame).toBe(true);
    const offer = pendingOffer(s, KARYN)!;
    expect(offer).toBeDefined();
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    const sf = idOf(used, 'Invented Starfleet');
    expect(turnTimedOn(used.table, sf)).toEqual([expect.objectContaining({ changes: { integrity: 2, cunning: 2, strength: 2 } })]);
    expect(turnTimedOn(used.table, idOf(used, 'Invented Common'))).toEqual([]);
    expect(turnTimedOn(nextTurn(used.table), sf)).toEqual([]);
  });

  it('is not offered when another personnel is removed from the game, nor on a stop', () => {
    expect(pendingOffer(pressAll(deal(removes.models[0], [SF, rowNamed(KARYN), COMMON])), KARYN)).toBeUndefined();
    expect(pendingOffer(pressAll(deal(stops.models[0], [SF, COMMON, rowNamed(KARYN)])), KARYN)).toBeUndefined();
  });
});

describe('Gabriel Bell American Hero (#2974)', () => {
  it.each([
    ['stopped', stops],
    ['killed', kills],
  ])('about to be %s, goes to the discard pile instead, and each personnel who costs 2 is attributes +1', (_how, list) => {
    const s = deal(list.models[0], [COSTS_2, COMMON, rowNamed(BELL)]);
    const bell = idOf(s, BELL);
    const offer = aboutToOffer(s, BELL)!;
    expect(offer).toBeDefined();
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(findInstanceAnywhere(used.table, bell)?.zone).toBe('discard');
    const two = idOf(used, 'Invented Two');
    expect(turnTimedOn(used.table, two)).toEqual([expect.objectContaining({ changes: { integrity: 1, cunning: 1, strength: 1 } })]);
    expect(turnTimedOn(used.table, idOf(used, 'Invented Common'))).toEqual([]);
    const done = pressAll(used);
    expect(findInstanceAnywhere(done.table, bell)?.zone).toBe('discard');
    // The others of the group are not stopped or killed in his place.
    expect(allOf(done.table).map((c) => c.id)).toEqual(expect.arrayContaining([two, idOf(used, 'Invented Common')]));
    expect(turnTimedOn(nextTurn(done.table), two)).toEqual([]);
  });

  it('is not offered when another personnel is about to be stopped, nor on a removal', () => {
    expect(aboutToOffer(deal(stops.models[0], [rowNamed(BELL), COMMON]), BELL)).toBeUndefined();
    expect(aboutToOffer(deal(removes.models[0], [COMMON, rowNamed(BELL)]), BELL)).toBeUndefined();
  });
});

describe('Synergy Drone (#2974)', () => {
  const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
    id,
    card: {
      collectorsinfo: id,
      imagefile: id,
      unique: 'n',
      gametext: '',
      cost: '1',
      name: id,
      originalName: id,
      ...row,
    } as CardInstance['card'],
    face: 'up',
    ...extra,
  });
  const planet = (id: string) => card(id, { type: 'mission', missiontype: 'p', mission: 'p', quadrant: 'a', points: '30', skills: 'Law' });
  const captive = (skills: string) =>
    card('cap', { type: 'personnel', affiliation: 'Romulan', species: 'Romulan', skills, integrity: '5', cunning: '5', strength: '5' });
  // Torture: "Choose one of your captives. Each of your Intelligence personnel gains that captive's skills until the end
  // of your turn." The drone has Intelligence for it.
  const start = (skills: string, turnTimed: TimedChange[] = []): GameState => {
    const drone = { id: 'sd', card: { ...rowNamed(DRONE), skills: 'Intelligence' }, face: 'up' } as CardInstance;
    const torture = { id: 'tor', card: rowNamed('Torture'), face: 'up' } as CardInstance;
    const slots: Partial<MissionSlot>[] = [{ awayTeam: [drone] }];
    const table: TableState = {
      ...initialTableState,
      segment: 'orders',
      hand: [torture],
      brig: [captive(skills)],
      turnTimed,
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission: i < 3 ? planet(`m${i}`) : null,
        ships: [],
        awayTeam: [],
        underMission: [],
        ...slots[i],
      })),
    };
    const game = initialGameState(table);
    return dispatch(dispatch(game, { type: 'useOrder', id: 'tor', order: 0 }), { type: 'effectStep', ids: ['cap'] });
  };
  const ownPlus = (n: number): TimedChange => ({
    title: DRONE,
    sourceId: 'sd',
    targetId: 'sd',
    changes: { integrity: n, cunning: n, strength: n },
  });

  it('gaining a skill he does not have, he is attributes +1 until the end of the turn', () => {
    const s = start('Honor');
    const offer = pendingOffer(s, DRONE)!;
    expect(offer).toBeDefined();
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(turnTimedOn(used.table, 'sd').filter((c) => c.sourceId === 'sd')).toEqual([
      expect.objectContaining({ changes: { integrity: 1, cunning: 1, strength: 1 } }),
    ]);
    expect(turnTimedOn(nextTurn(used.table), 'sd')).toEqual([]);
  });

  it('is not offered for a skill he already had, which the event marks', () => {
    const s = start('Intelligence');
    expect(gameEventsOf(s.log.at(-1)!, s.table).filter((e) => e.kind === 'skillGained')).toEqual([
      expect.objectContaining({ skill: 'Intelligence', alreadyHad: true }),
    ]);
    expect(pendingOffer(s, DRONE)).toBeUndefined();
    const honor = start('Honor');
    expect(gameEventsOf(honor.log.at(-1)!, honor.table).filter((e) => e.kind === 'skillGained')).toEqual([
      { kind: 'skillGained', cards: [{ id: 'sd', name: DRONE }], skill: 'Honor', step: 'skill.gained' },
    ]);
  });

  it('is not offered while he is stopped', () => {
    const s = start('Honor');
    const table = tableReducer(s.table, { type: 'setStopped', ids: ['sd'], stopped: true });
    expect(pendingOffer({ ...s, table }, DRONE)).toBeUndefined();
  });

  it('(limit +4): offered at +3 of his own this turn, not at +4, so the fifth gain adds nothing', () => {
    expect(pendingOffer(start('Honor', [ownPlus(1), ownPlus(1), ownPlus(1)]), DRONE)).toBeDefined();
    expect(pendingOffer(start('Honor', [ownPlus(1), ownPlus(1), ownPlus(1), ownPlus(1)]), DRONE)).toBeUndefined();
  });
});
