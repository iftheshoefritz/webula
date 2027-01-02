// Issue #3043 (18a-2 of #2834): four orders of personnel that kill themselves or take a personnel from the discard pile.
// Yassim Vocal Martyr, Macius, Ke Hovath The Sirah and Borum Selfless Hero are their real rows of the card data; every
// other card is invented.
import { renderHook } from '@testing-library/react';
import { availableOrdersOf } from '../../../app/decks/practice/game/pending';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { isEffectStepRecord } from '../../../app/decks/practice/game/record/entries';
import { removedFromGameEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { orderModelsOf } from '../../../lib/orderModels';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const YASSIM = 'Yassim Vocal Martyr';

const card = (id: string, row: Record<string, unknown>): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    cost: '1',
    gametext: '',
    name: id,
    originalName: id,
    ...row,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, affiliation: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, {
    type: 'personnel',
    affiliation,
    species: 'Bajoran',
    skills: 'Physics',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...extra,
  });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};
const SHIP = card('ship', { type: 'ship', affiliation: 'Bajoran' });

function table(awayTeam: CardInstance[], over: Partial<TableState> = {}, crew?: CardInstance[]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: card(`m${i}`, { type: 'mission', name: `mission ${i}`, originalName: `Mission ${i}`, missiontype: 'P' }),
      ships: i === 1 && crew ? [{ ...SHIP, crew }] : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    ...over,
  };
}

const run = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);
const offered = (s: GameState, id: string) => availableOrdersOf(s).some((o) => o.instance.id === id);
const panelOf = (game: GameState) =>
  renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: jest.fn(),
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  ).result.current.orderStep;

describe('Yassim Vocal Martyr (#3043)', () => {
  it('quotes the Order', () => {
    expect(orderModelsOf(YASSIM).map((m) => m.text)).toEqual(['Say "Evil must be opposed" and kill this personnel.']);
  });

  it('has no cost, and kills her as its effect', () => {
    const s = initialGameState(table([real(YASSIM, 'y'), person('kira', 'Bajoran')]));
    expect(offered(s, 'y')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'y', order: 0 });
    expect(used).not.toBe(s);
    // Nothing paid: she is still in play until the effect runs, and the panel confirms the kill.
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['y', 'kira']);
    expect(panelOf(used)).toMatchObject({ step: 'orderCost', task: 'Kill this personnel', action: 'Kill', noPick: true });
    const done = run(used, { type: 'effectStep' });
    expect(done.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['kira']);
    expect(done.table.discard.map((c) => c.id)).toEqual(['y']);
    expect(gameLogText(done.log)).toMatch(/killed Yassim/);
  });

  it('kills her aboard a ship too', () => {
    const s = initialGameState(table([], {}, [real(YASSIM, 'y')]));
    const done = run(s, { type: 'useOrder', id: 'y', order: 0 }, { type: 'effectStep' });
    expect(done.table.missions[1].ships[0].crew).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toEqual(['y']);
  });
});

describe('Macius (#3043)', () => {
  const MACIUS = 'Macius';
  const eddington = person('eddington', 'Non-Aligned', { icons: '[Maq]', species: 'Human' });
  const kira = person('kira', 'Bajoran');
  const discard = () => [eddington, real('For the Cause', 'ftc'), kira];

  it('quotes the Order', () => {
    expect(orderModelsOf(MACIUS).map((m) => m.text)).toEqual([
      'Place this personnel in your discard pile to take a [Maq] personnel or {For the Cause} from your discard pile into hand.',
    ]);
  });

  it('places him in the discard pile, then takes a [Maq] personnel or For the Cause into hand', () => {
    const s = initialGameState(table([real(MACIUS, 'mac'), person('odo', 'Bajoran')], { discard: discard() }));
    expect(offered(s, 'mac')).toBe(true);
    const used = run(s, { type: 'useOrder', id: 'mac', order: 0 });
    // The cost: Macius from the away team to the discard pile.
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['odo']);
    expect(used.table.discard.map((c) => c.id)).toContain('mac');
    // The panel offers the [Maq] personnel, him among them, and For the Cause.
    const step = panelOf(used);
    expect(step).toMatchObject({ step: 'orderCost', task: 'Take a [Maq] personnel or {For the Cause} from your discard pile into hand' });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['eddington', 'ftc', 'mac']);
    // A personnel that is not [Maq] is refused.
    expect(run(used, { type: 'effectStep', ids: ['kira'] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['eddington'] });
    expect(done.table.hand.map((c) => c.id)).toEqual(['eddington']);
    expect(gameLogText(done.log)).toMatch(/eddington/);
    const cause = run(used, { type: 'effectStep', ids: ['ftc'] });
    expect(cause.table.hand.map((c) => c.id)).toEqual(['ftc']);
  });

  it('may take himself back, a [Maq] personnel in the discard pile once the cost is paid', () => {
    const s = initialGameState(table([real(MACIUS, 'mac')], { discard: [kira] }));
    const done = run(s, { type: 'useOrder', id: 'mac', order: 0 }, { type: 'effectStep', ids: ['mac'] });
    expect(done.table.hand.map((c) => c.id)).toEqual(['mac']);
    expect(done.table.discard.map((c) => c.id)).toEqual(['kira']);
  });
});

describe('Ke Hovath The Sirah (#3043)', () => {
  const KE = 'Ke Hovath The Sirah';
  const orb = card('orb', { type: 'event', keywords: 'Artifact. Orb.' });
  const other = card('other', { type: 'event', keywords: 'Artifact.' });
  const kira = person('kira', 'Bajoran');
  const worf = person('worf', 'Klingon', { species: 'Klingon' });

  it('quotes the Order, once each turn', () => {
    const [model] = orderModelsOf(KE);
    expect(model.text).toBe('Exchange an Orb from hand with a [Baj] personnel in your discard pile. You may do this only once each turn.');
    expect(model.limit).toBeDefined();
  });

  it('exchanges an Orb of the hand with a [Baj] personnel of the discard pile, once each turn', () => {
    const s = initialGameState(table([real(KE, 'ke')], { hand: [orb, other], discard: [kira, worf] }));
    const used = run(s, { type: 'useOrder', id: 'ke', order: 0 });
    // The panel offers the Orb and the [Baj] personnel, a pair or none.
    const step = panelOf(used);
    expect(step).toMatchObject({
      step: 'orderCost',
      task: 'Exchange an Orb from hand with a [Baj] personnel in your discard pile',
      count: 2,
      upTo: true,
    });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['orb', 'kira']);
    expect(step.accepts?.(['orb', 'kira'])).toBe(true);
    expect(step.accepts?.(['orb'])).toBe(false);
    // Not an Orb, not a [Baj] personnel: refused.
    expect(run(used, { type: 'effectStep', handId: 'other', ids: ['kira'] })).toBe(used);
    expect(run(used, { type: 'effectStep', handId: 'orb', ids: ['worf'] })).toBe(used);
    const done = run(used, { type: 'effectStep', handId: 'orb', ids: ['kira'] });
    expect(done.table.hand.map((c) => c.id)).toEqual(['other', 'kira']);
    expect(done.table.discard.map((c) => c.id).sort()).toEqual(['orb', 'worf']);
    expect(gameLogText(done.log)).toMatch(/exchanged orb from hand with kira from the discard pile; kira goes into hand/);
    // Once each turn.
    expect(offered(done, 'ke')).toBe(false);
  });

  it('has no effect with no Orb in hand, and takes no pick then', () => {
    const s = initialGameState(table([real(KE, 'ke')], { hand: [other], discard: [kira] }));
    const used = run(s, { type: 'useOrder', id: 'ke', order: 0 });
    expect(run(used, { type: 'effectStep', handId: 'other', ids: ['kira'] })).toBe(used);
    const none = run(used, { type: 'effectStep' });
    expect(none).not.toBe(used);
    expect(none.table.hand.map((c) => c.id)).toEqual(['other']);
    expect(gameLogText(none.log)).toMatch(/exchanged no card/);
  });
});

describe('Borum Selfless Hero (#3043)', () => {
  const BORUM = 'Borum Selfless Hero';
  const leader = person('leader', 'Bajoran', { skills: 'Leadership Physics' });
  const noLeader = person('kira', 'Bajoran');
  const klingonLeader = person('martok', 'Klingon', { species: 'Klingon', skills: 'Leadership' });

  it('quotes the Order', () => {
    expect(orderModelsOf(BORUM).map((m) => m.text)).toEqual([
      'Exchange this personnel with a [Baj] Leadership personnel in your discard pile, then remove this personnel from the game.',
    ]);
  });

  it('puts the picked personnel in his place in the away team, and removes him from the game', () => {
    const s = initialGameState(table([real(BORUM, 'bo'), person('ro', 'Bajoran')], { discard: [leader, noLeader, klingonLeader] }));
    const used = run(s, { type: 'useOrder', id: 'bo', order: 0 });
    const step = panelOf(used);
    expect(step).toMatchObject({ step: 'orderCost', action: 'Exchange', count: 1 });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['leader']);
    // Not a [Baj] Leadership personnel, or no pick with one to take: refused.
    expect(run(used, { type: 'effectStep', ids: ['kira'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: ['martok'] })).toBe(used);
    expect(run(used, { type: 'effectStep', ids: [] })).toBe(used);
    const done = run(used, { type: 'effectStep', ids: ['leader'] });
    expect(done.table.missions[0].awayTeam.map((c) => c.id).sort()).toEqual(['leader', 'ro']);
    expect(done.table.discard.find((c) => c.id === 'bo')).toMatchObject({ removedFromGame: true });
    expect(done.table.discard.filter((c) => !c.removedFromGame).map((c) => c.id)).toEqual(['kira', 'martok']);
    expect(gameLogText(done.log)).toMatch(
      /exchanged Borum Selfless Hero with leader from the discard pile; leader takes that place at Mission 0.*removed Borum Selfless Hero from the game/,
    );
    const records = done.log.flatMap((e) => ('effect' in e && e.effect && 'steps' in e.effect ? e.effect.steps : []));
    expect(records).toHaveLength(1);
    expect(records.every(isEffectStepRecord)).toBe(true);
    expect(removedFromGameEventsOf(done.table, { steps: records } as never)).toMatchObject([{ kind: 'removedFromGame', from: 'thisCard' }]);
  });

  it("aboard a ship, the picked personnel joins the ship's crew", () => {
    const s = initialGameState(table([], { discard: [leader] }, [real(BORUM, 'bo')]));
    const done = run(s, { type: 'useOrder', id: 'bo', order: 0 }, { type: 'effectStep', ids: ['leader'] });
    expect(done.table.missions[1].ships[0].crew!.map((c) => c.id)).toEqual(['leader']);
  });

  it('with no such personnel in the discard pile, is only removed from the game', () => {
    const s = initialGameState(table([real(BORUM, 'bo')], { discard: [noLeader] }));
    const used = run(s, { type: 'useOrder', id: 'bo', order: 0 });
    expect(panelOf(used)).toMatchObject({ step: 'orderCost', count: 0, noPick: true });
    const done = run(used, { type: 'effectStep', ids: [] });
    expect(done.table.missions[0].awayTeam).toEqual([]);
    expect(done.table.discard.find((c) => c.id === 'bo')).toMatchObject({ removedFromGame: true });
  });
});
