// Issue #2784 (part 5c of #2764): the responses after a personnel is stopped, the `stopped` event, not prevents.
//
// "When your card is stopped, you do not "lose command" of that card." (Rulebook v4, Glossary › stopped, p. 19) The
// stop stands; each row answers it. The cards are invented, with the titles of the shipped cards.
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { GameAction, GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { returnedEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { type PlayEffectRecord, RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, name: string, extra: Record<string, unknown> = {}, instance: Partial<CardInstance> = {}) =>
  card(id, { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2', affiliation: 'federation', ...extra }, instance);
const deckCard = (id: string, extra: Record<string, unknown> = {}) =>
  card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1', ...extra }, { face: 'down' });
const planet = card('rock', { type: 'mission', name: 'rock', originalName: 'Rock', missiontype: 'p', quadrant: 'a' });

// A table with `team` as the away team at the planet of slot 0.
function table(team: CardInstance[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    drawDeck: Array.from({ length: 5 }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? planet : null,
      ships: [],
      awayTeam: i === 0 ? team : [],
      underMission: [],
    })),
    ...extra,
  };
}

const entry = (body: object): RecordEntry => ({ turn: 1, ...body }) as RecordEntry;
// The table after a dilemma stopped `names` (they are stopped on `t`), with the dilemma's entry last in the log.
const stoppedByDilemma = (t: TableState, ...names: string[]): GameState => ({
  ...initialGameState(t),
  log: [entry({ kind: 'dilemmaResolved', dilemma: 'Pit', ops: [{ op: 'stop', cards: names }] })],
});
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => pendingTriggersOf(game).find((o) => o.name === name);
const use = (game: GameState, name: string, ids?: string[]): GameState =>
  send(game, { type: 'useTrigger', target: offerOf(game, name)!.target, ...(ids ? { ids } : {}) });
const stop = (...ids: string[]): GameAction => ({ type: 'setStopped', ids, stopped: true });

describe('Beverly Crusher Chief Physician (#2784)', () => {
  const BEVERLY = 'Beverly Crusher Chief Physician';
  const TEXT = 'When this personnel is stopped by a dilemma, you may take a [TNG] personnel from your discard pile into hand.';
  const discard = [person('tng', 'Geordi', { icons: '[TNG]' }), person('voy', 'Harry', { icons: '[Voy]' })];
  const team = (stopped = true) => [
    person('bev', BEVERLY, { icons: '[Cmd][TNG]' }, stopped ? { stopped: true } : {}),
    person('o1', 'Other'),
  ];

  it('is offered, as a may, on her stop by a dilemma, quoting the card', () => {
    const offer = offerOf(stoppedByDilemma(table(team(), { discard }), BEVERLY), BEVERLY)!;
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(true);
    expect(offer.event).toMatchObject({ kind: 'stopped', byDilemma: true });
  });

  it('takes a [TNG] personnel from the discard pile into hand, never another', () => {
    const game = stoppedByDilemma(table(team(), { discard }), BEVERLY);
    const taken = send(use(game, BEVERLY), { type: 'effectStep', ids: ['tng'] });
    expect(taken.table.hand.map((c) => c.id)).toEqual(['tng']);
    expect(taken.table.discard.map((c) => c.id)).toEqual(['voy']);
    const wrong = use(game, BEVERLY);
    expect(send(wrong, { type: 'effectStep', ids: ['voy'] }).table.hand).toEqual([]);
  });

  it('is not offered on a stop by the player, nor on the stop of another personnel', () => {
    expect(offerOf(send(initialGameState(table(team(false), { discard })), stop('bev')), BEVERLY)).toBeUndefined();
    const other = table([...team(false).slice(0, 1), person('o1', 'Other', {}, { stopped: true })], { discard });
    expect(offerOf(stoppedByDilemma(other, 'Other'), BEVERLY)).toBeUndefined();
  });
});

describe("Data's Emotion Chip (#2784)", () => {
  const CHIP = "Data's Emotion Chip";
  const TEXT =
    'When your Android present is stopped by a dilemma, you may examine the top three cards of your deck and replace them in any order.';
  const chip = card('chip', { type: 'equipment', name: CHIP.toLowerCase(), originalName: CHIP, cost: '2' });
  const android = (stopped = true) => person('data', 'Data', { species: 'Android' }, stopped ? { stopped: true } : {});
  const human = person('hu', 'Human', { species: 'Human' }, { stopped: true });

  it('is offered, as a may, on the stop by a dilemma of an Android in its away team, quoting the card', () => {
    const offer = offerOf(stoppedByDilemma(table([chip, android(), person('o1', 'Other')]), 'Data'), CHIP)!;
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(true);
  });

  it('examines the top three cards and replaces them in the order the player gives', () => {
    const used = use(stoppedByDilemma(table([chip, android()]), 'Data'), CHIP);
    const ordered = send(used, { type: 'effectStep', take: [], top: ['d3', 'd1', 'd2'] });
    expect(ordered.table.drawDeck.map((c) => c.id)).toEqual(['d3', 'd1', 'd2', 'd4', 'd5']);
  });

  it('is not offered on the stop of a non-Android, of an Android elsewhere, or a stop by the player', () => {
    expect(offerOf(stoppedByDilemma(table([chip, human]), 'Human'), CHIP)).toBeUndefined();
    const elsewhere: TableState = table([chip]);
    elsewhere.missions[1] = { ...elsewhere.missions[1], mission: planet, awayTeam: [android()] };
    expect(offerOf(stoppedByDilemma(elsewhere, 'Data'), CHIP)).toBeUndefined();
    expect(offerOf(send(initialGameState(table([chip, android(false)])), stop('data')), CHIP)).toBeUndefined();
  });
});

describe('Tom Paris "Starfleet Observer" (#2784)', () => {
  const TOM = 'Tom Paris "Starfleet Observer"';
  const TEXT =
    'When this personnel is stopped by a dilemma, you may discard a card from hand to choose one: draw two cards; or take a [Maq] personnel from your discard pile into your hand.';
  const hand = [card('h1', { type: 'event', name: 'h1', originalName: 'H1', cost: '1' })];
  const discard = [person('maq', 'Kalita', { icons: '[Cmd][Maq]' }), person('voy', 'Harry', { icons: '[Voy]' })];
  const team = (stopped = true) => [person('tom', TOM, { icons: '[Voy]' }, stopped ? { stopped: true } : {})];
  const stoppedTom = (extra: Partial<TableState> = { hand, discard }) => stoppedByDilemma(table(team(), extra), TOM);

  it('is offered, as a may, on his stop by a dilemma, quoting the card, and not with an empty hand', () => {
    const offer = offerOf(stoppedTom(), TOM)!;
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(true);
    expect(offerOf(stoppedTom({ discard }), TOM)).toBeUndefined();
    expect(offerOf(send(initialGameState(table(team(false), { hand, discard })), stop('tom')), TOM)).toBeUndefined();
  });

  it('discards the card, then draws two cards', () => {
    const used = use(stoppedTom(), TOM, ['h1']);
    expect(used.table.discard.map((c) => c.id)).toContain('h1');
    const drawn = send(send(used, { type: 'effectStep', option: 0 }), { type: 'effectStep' });
    expect(drawn.table.hand.map((c) => c.id)).toEqual(['d1', 'd2']);
    expect(logEntryText(drawn.log.at(-1)!)).toMatch(/: discarded H1, then chose to draw two cards, then drew 2 cards$/);
  });

  it('discards the card, then takes a [Maq] personnel from the discard pile, never another', () => {
    const chosen = send(use(stoppedTom(), TOM, ['h1']), { type: 'effectStep', option: 1 });
    expect(send(chosen, { type: 'effectStep', ids: ['voy'] }).table.hand).toEqual([]);
    expect(send(chosen, { type: 'effectStep', ids: ['maq'] }).table.hand.map((c) => c.id)).toEqual(['maq']);
  });
});

describe('Larson Security Team Member (#2784)', () => {
  const LARSON = 'Larson Security Team Member';
  const TEXT = 'When your [Voy] personnel present is stopped, stop this personnel.';
  const larson = (stopped = false) => person('lar', LARSON, { icons: '[Stf][Voy]' }, stopped ? { stopped: true } : {});
  const voy = (stopped = false) => person('voy', 'Harry', { icons: '[Voy]' }, stopped ? { stopped: true } : {});
  const tng = person('tng', 'Geordi', { icons: '[TNG]' });

  it('is offered, as a must, on a stop by the player of a [Voy] personnel present, quoting the card', () => {
    const offer = offerOf(send(initialGameState(table([larson(), voy()])), stop('voy')), LARSON)!;
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(false);
  });

  it('stops Larson, and nobody else', () => {
    const game = stoppedByDilemma(table([larson(), voy(true), tng]), 'Harry');
    const used = use(game, LARSON);
    const team = used.table.missions[0].awayTeam;
    expect(team.filter((c) => c.stopped).map((c) => c.id)).toEqual(['lar', 'voy']);
    expect(offerOf(used, LARSON)).toBeUndefined();
    expect(logEntryText(used.log.at(-1)!)).toBe('Larson Security Team Member: stopped Larson Security Team Member');
  });

  it('is not offered on his own stop, a stop of the group with him in it, a non-[Voy] stop, or a [Voy] elsewhere', () => {
    expect(offerOf(send(initialGameState(table([larson(), voy()])), stop('lar')), LARSON)).toBeUndefined();
    expect(offerOf(send(initialGameState(table([larson(), voy()])), stop('lar', 'voy')), LARSON)).toBeUndefined();
    expect(offerOf(send(initialGameState(table([larson(), tng])), stop('tng')), LARSON)).toBeUndefined();
    const elsewhere: TableState = table([larson()]);
    elsewhere.missions[1] = { ...elsewhere.missions[1], mission: planet, awayTeam: [voy()] };
    expect(offerOf(send(initialGameState(elsewhere), stop('voy')), LARSON)).toBeUndefined();
  });
});

describe('Rachel Garrett Displaced Captain (#2784)', () => {
  const RACHEL = 'Rachel Garrett Displaced Captain';
  const TEXT = "When this personnel is stopped by a dilemma, randomly return one of your personnel present to his or her owner's hand.";
  const rachel = (stopped = true) => person('rac', RACHEL, { icons: '[Cmd][E][Pa]' }, stopped ? { stopped: true } : {});
  const others = [
    person('o1', 'One'),
    person('o2', 'Two', {}, { stopped: true }),
    card('eq', { type: 'equipment', name: 'tricorder', originalName: 'Tricorder', cost: '1' }),
    person('o3', 'Three'),
  ];
  afterEach(() => jest.restoreAllMocks());

  it('is offered, as a must, on her stop by a dilemma, quoting the card, and not on a stop by the player', () => {
    const offer = offerOf(stoppedByDilemma(table([rachel(), ...others]), RACHEL), RACHEL)!;
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(false);
    expect(offerOf(send(initialGameState(table([rachel(false), ...others])), stop('rac')), RACHEL)).toBeUndefined();
  });

  it('shows a confirm with no pick', () => {
    const game = use(stoppedByDilemma(table([rachel(), ...others]), RACHEL), RACHEL);
    const { result } = renderHook(() =>
      useEffectStages({
        table: game.table,
        game,
        data: [],
        dispatch: jest.fn(),
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand: jest.fn(),
      }),
    );
    expect(result.current.triggerStep).toMatchObject({ step: 'orderCost', action: 'Return', count: 0, noPick: true });
  });

  it.each([
    [0, 'o1', 'One'],
    [0.99, 'o3', 'Three'],
  ])('returns the unstopped personnel present of the roll %d, never her, a stopped one or an equipment', (roll, id, name) => {
    jest.spyOn(Math, 'random').mockReturnValue(roll);
    const start = stoppedByDilemma(table([rachel(), ...others]), RACHEL);
    const returned = send(use(start, RACHEL), { type: 'effectStep' });
    expect(returned.table.hand.map((c) => c.id)).toEqual([id]);
    expect(returned.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['rac', 'o1', 'o2', 'eq', 'o3'].filter((c) => c !== id));
    expect(returnedEventsOf(returned.table, (returned.log.at(-1) as { effect: PlayEffectRecord }).effect)).toMatchObject([
      { kind: 'returned', to: 'hand', cards: [{ id }] },
    ]);
    expect(logEntryText(returned.log.at(-1)!)).toBe(`${RACHEL}: returned ${name} to hand`);
    expect(offerOf(returned, RACHEL)).toBeUndefined();
  });

  it('returns no one when no other unstopped personnel is present', () => {
    const used = send(use(stoppedByDilemma(table([rachel(), others[1], others[2]]), RACHEL), RACHEL), { type: 'effectStep' });
    expect(used.table.hand).toEqual([]);
    expect(logEntryText(used.log.at(-1)!)).toBe(`${RACHEL}: returned no personnel`);
  });
});
