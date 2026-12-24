// Issue #2955 (7c-2 of #2766): Orb of Prophecy and Change, "When your personnel present begin a mission attempt, you
// may exchange a personnel present with a personnel of the same affiliation in your discard pile if both of them could
// be played at the same headquarters mission you command. You may do this only once each turn." The Orb and Bajor
// Blessed of the Prophets are their real rows of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ORB = 'Orb of Prophecy and Change';
const BAJOR = 'Bajor Blessed of the Prophets';

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const person = (id: string, affiliation: string): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Physics', affiliation, species: 'Bajoran' });
const real = (title: string, id: string): CardInstance => {
  const found = cardData.find((r) => r.originalName === title);
  if (!found) throw new Error(`no row ${title}`);
  return { id, card: { ...found, count: 1 } as CardInstance['card'], face: 'up' };
};
const planet = card('m0', 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics', keywords: '' });

function soloTable(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offerOf = (game: GameState): TriggerOffer | undefined =>
  pendingTriggersOf(game).find((o) => o.name === ORB && o.row.event.kind === 'attemptStarted');

const kira = person('kira', 'Bajoran');
const odo = person('odo', 'Bajoran');
const worf = person('worf', 'Klingon');
const kurn = person('kurn', 'Klingon');

/** An attempt of the away team `team` at the planet of slot 0, Bajor at slot 1 (unless `noHq`), `discard` beside. */
function started(team: CardInstance[], discard: CardInstance[], opts: { noHq?: true; elsewhere?: CardInstance[] } = {}): GameState {
  const slots: Partial<MissionSlot>[] = [
    { mission: planet, awayTeam: team },
    { mission: opts.noHq ? card('m1', 'mission', { missiontype: 'p' }) : real(BAJOR, 'm1'), awayTeam: opts.elsewhere ?? [] },
  ];
  const game = initialGameState(soloTable(slots, { discard }));
  return dispatch(game, {
    type: 'startAttempt',
    missionIndex: 0,
    personnel: team.filter((c) => c.card.type === 'personnel').length,
    subtract: 0,
  });
}

const panelOf = (game: GameState) => {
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
  return result;
};

describe('Orb of Prophecy and Change (#2955)', () => {
  it('is a "may" offer once each turn when its personnel present begin an attempt', () => {
    const offer = offerOf(started([real(ORB, 'orb'), kira], [odo]))!;
    expect(offer).toBeDefined();
    expect(offer.row.may).toBe(true);
    expect(offer.row.limit).toBeDefined();
  });

  it('exchanges a personnel present with one of the same affiliation in the discard pile, both playable at Bajor', () => {
    const game = started([real(ORB, 'orb'), kira, worf], [odo, kurn]);
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game)!.target });
    expect(used).not.toBe(game);
    // Two of one affiliation that Bajor does not take (`reportsToMatches`): refused.
    expect(dispatch(used, { type: 'effectStep', tableId: 'worf', ids: ['kurn'] })).toBe(used);
    // Two of different affiliations: refused.
    expect(dispatch(used, { type: 'effectStep', tableId: 'kira', ids: ['kurn'] })).toBe(used);
    const done = dispatch(used, { type: 'effectStep', tableId: 'kira', ids: ['odo'] });
    expect(done).not.toBe(used);
    // Odo joins the attempt in Kira's place; Kira goes to the discard pile. The attempt counts the same personnel.
    expect(done.table.missions[0].awayTeam.map((c) => c.id).sort()).toEqual(['odo', 'orb', 'worf']);
    expect(done.table.discard.map((c) => c.id)).toContain('kira');
    expect(done.table.discard.map((c) => c.id)).not.toContain('odo');
    expect(done.table.attempt?.personnel).toBe(game.table.attempt?.personnel);
    expect(gameLogText(done.log)).toMatch(/exchanged kira with odo from the discard pile; odo joins the attempt at m0/);
    // Once each turn: a second attempt this turn has no offer.
    const again = dispatch(dispatch(done, { type: 'endAttempt' } as GameAction), {
      type: 'startAttempt',
      missionIndex: 0,
      personnel: 2,
      subtract: 0,
    });
    expect(again.table.attempt).toBeDefined();
    expect(offerOf(again)).toBeUndefined();
  });

  it('offers in its panel the personnel present and those of the discard pile that make a pair', () => {
    const game = started([real(ORB, 'orb'), kira, worf], [odo, kurn]);
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game)!.target });
    const step = panelOf(used).current.triggerStep;
    expect(step).toMatchObject({ step: 'orderCost', count: 2, upTo: true });
    if (step?.step !== 'orderCost') throw new Error('no orderCost');
    expect(step.cards.map((c) => c.id)).toEqual(['kira', 'odo']);
    expect(step.accepts?.(['kira', 'odo'])).toBe(true);
    expect(step.accepts?.(['kira'])).toBe(false);
    expect(step.accepts?.([])).toBe(true);
  });

  it('has no effect with no pair to take, and takes no pick then', () => {
    // No headquarters mission: no headquarters both could be played at.
    const game = started([real(ORB, 'orb'), kira], [odo], { noHq: true });
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game)!.target });
    expect(dispatch(used, { type: 'effectStep', tableId: 'kira', ids: ['odo'] })).toBe(used);
    const none = dispatch(used, { type: 'effectStep' });
    expect(none).not.toBe(used);
    expect(none.table.missions[0].awayTeam.map((c) => c.id)).toEqual(['orb', 'kira']);
    expect(gameLogText(none.log)).toMatch(/exchanged no personnel/);
  });

  it('is not offered when the Orb is not present with the attempting personnel', () => {
    expect(offerOf(started([kira], [odo], { elsewhere: [real(ORB, 'orb'), person('vedek', 'Bajoran')] }))).toBeUndefined();
  });
});
