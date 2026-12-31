// Issue #2960 (8c-1 of #2767): a skill used, and the destination of a played event. The real cards beside invented ones.
// - Tolian Soran Renegade Scientist: "When this personnel uses a skill, randomly stop one of your personnel present."
// - William T. Riker Surprised Witness: "When this personnel uses a skill at a [DQ] mission, shuffle him into his owner's
//   deck."
// - Sarin Charmer: "When you play a Replicate event, you may kill this personnel to put that event in your hand instead of
//   destroying it."
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { turnCounters } from '../../../app/decks/practice/game/record/facts';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { finishResolving } from '../../../app/decks/practice/game/resolve';
import { stopRandomPresent } from '../../../lib/effectSteps';
import { runStop } from '../../../app/decks/practice/game/instructions/stop';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const SORAN = 'Tolian Soran Renegade Scientist';
const RIKER = 'William T. Riker Surprised Witness';
const SARIN = 'Sarin Charmer';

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
const person = (id: string, row: Record<string, unknown> = {}) =>
  card(id, {
    type: 'personnel',
    affiliation: 'Romulan',
    species: 'Romulan',
    skills: 'Law',
    integrity: '5',
    cunning: '5',
    strength: '5',
    ...row,
  });
const deckCard = (id: string, row: Record<string, unknown> = {}) => card(id, { type: 'event', ...row }, { face: 'down' });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const planet = (id: string) => card(id, { type: 'mission', missiontype: 'p', mission: 'p', quadrant: 'a', points: '30', skills: 'Law' });

function table(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'playAndDraw',
    drawDeck: Array.from({ length: 6 }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i < 3 ? planet(`m${i}`) : null,
      ships: [],
      awayTeam: [],
      underMission: [],
      ...slots[i],
    })),
    ...extra,
  };
}

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offered = (game: GameState) => pendingTriggersOf(game).map((o) => o.name);
const offerOf = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name === name);
const take = (game: GameState, name: string, ids?: string[]) =>
  send(game, { type: 'useTrigger', target: offerOf(game, name)!.target, ...(ids ? { ids } : {}) });
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);

// The completion of slot 0 by its away team in an attempt, which asks for the users of a skill (`cover: 'user'`).
const completed = (mission: CardInstance, team: CardInstance[]): GameState =>
  [
    { type: 'startAttempt', missionIndex: 0, personnel: team.length, subtract: 0 } as GameAction,
    { type: 'setMissionCompleted', missionIndex: 0, completed: true } as GameAction,
  ].reduce(send, initialGameState(table([{ mission, awayTeam: team }], { segment: 'orders' })));
const at = (skills: string, quadrant = 'a') =>
  card('goal', { type: 'mission', missiontype: 'p', mission: 'p', quadrant, points: '30', affiliation: '', skills });
const skillOf = (name: string) => /[a-z]+/i.exec(String(real('x', name).card!.skills))![0];

describe('Tolian Soran Renegade Scientist (#2960)', () => {
  const skill = skillOf(SORAN);
  const ann = person('ann', { skills: 'Anthropology' });
  afterEach(() => jest.restoreAllMocks());

  it('is offered, and must be used, when he uses a skill, and not when another personnel does', () => {
    const game = completed(at(skill), [real('him', SORAN), ann]);
    expect(offered(game)).toEqual([SORAN]);
    expect(offerOf(game, SORAN)!.row.may).toBe(false);
    expect(offered(completed(at(skill), [person('bob', { skills: skill }), real('him', SORAN)]))).toEqual([]);
  });

  it.each([
    [0, 'him'],
    [0.99, 'ann'],
  ])('stops the personnel present at the roll %d, himself among them', (roll, stopped) => {
    const game = completed(at(skill), [real('him', SORAN), ann]);
    jest.spyOn(Math, 'random').mockReturnValue(roll);
    const used = take(game, SORAN);
    expect(used.table.missions[0].awayTeam.filter((c) => c.stopped).map((c) => c.id)).toEqual([stopped]);
    expect(gameEventsOf(used.log.at(-1)!, used.table).filter((e) => e.kind === 'stopped')).toHaveLength(1);
    expect(offered(used)).toEqual([]);
  });

  it('rolls over the unstopped personnel present alone, and stops nobody when there is none', () => {
    const stopped = { stopped: true };
    const away = (him: Partial<CardInstance>) =>
      table([
        { awayTeam: [{ ...real('him', SORAN), ...him }, { ...ann, ...stopped }, card('eq', { type: 'equipment' })] },
        { awayTeam: [person('far')] },
      ]);
    const one = runStop(away({}), undefined, stopRandomPresent(), 'him', 0.99)!;
    expect(one.record).toEqual({ step: 'stopUsers', cards: [SORAN] });
    expect(runStop(away(stopped), undefined, stopRandomPresent(), 'him', 0.99)!.record).toEqual({ step: 'stopUsers', cards: [] });
    // A roll that is missing, or out of range, changes nothing.
    expect(runStop(away({}), undefined, stopRandomPresent(), 'him')).toBeNull();
    expect(runStop(away({}), undefined, stopRandomPresent(), 'him', 1)).toBeNull();
  });
});

describe('William T. Riker Surprised Witness (#2960)', () => {
  const skill = skillOf(RIKER);

  it('goes into the draw deck, shuffled, when he uses a skill at a [DQ] mission', () => {
    const game = completed(at(skill, 'd'), [real('him', RIKER), person('ann')]);
    expect(offered(game)).toEqual([RIKER]);
    expect(offerOf(game, RIKER)!.row.may).toBe(false);
    const used = take(game, RIKER);
    expect(ids(used.table.missions[0].awayTeam)).toEqual(['ann']);
    expect(ids(used.table.drawDeck).sort()).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'him']);
    expect(logEntryText(used.log.at(-1)!)).toContain('shuffled');
  });

  it('is not offered at a mission of another quadrant, or when he uses no skill', () => {
    expect(offered(completed(at(skill, 'a'), [real('him', RIKER)]))).toEqual([]);
    expect(offered(completed(at(skill, 'd'), [person('ann', { skills: skill }), real('him', RIKER)]))).toEqual([]);
  });
});

describe('Sarin Charmer (#2960)', () => {
  const start = (event: CardInstance, sarin: Partial<CardInstance> = {}) =>
    initialGameState(table([{ awayTeam: [{ ...real('sarin', SARIN), ...sarin }] }], { hand: [event] }));
  const play = (game: GameState) => send(game, { type: 'move', id: 'ev', to: 'resolving' });
  const replicate = () => card('ev', { type: 'event', cost: '3', keywords: 'Prophet. Replicate - Spend two counters.' });

  it('is killed to put a Replicate event in the hand once it has resolved, with no refund', () => {
    const played = play(start(replicate()));
    expect(offered(played)).toEqual([SARIN]);
    expect(offerOf(played, SARIN)!.row.may).toBe(true);
    const used = take(played, SARIN);
    expect(ids(used.table.missions[0].awayTeam)).toEqual([]);
    expect(ids(used.table.discard)).toEqual(['sarin']);
    // Its text resolves first: the event is still in the resolving zone.
    expect(ids(used.table.resolving)).toEqual(['ev']);
    const done = finishResolving(used.table, 'ev', false);
    expect(ids(done.hand)).toEqual(['ev']);
    expect(ids(done.discard)).toEqual(['sarin']);
    const byHand = send(used, { type: 'move', id: 'ev', to: 'hand' });
    expect(turnCounters(byHand.log, byHand.table.turn)).toEqual(turnCounters(played.log, played.table.turn));
  });

  it('leaves the event to its own text when he is not used, or when the text removes it from the game', () => {
    const played = play(start(replicate()));
    expect(ids(finishResolving(played.table, 'ev', false).discard)).toEqual(['ev']);
    expect(ids(finishResolving(take(played, SARIN).table, 'ev', true).hand)).toEqual([]);
  });

  it('hears a published Replicate event, and no other event, nor while he is stopped', () => {
    expect(offered(play(start(real('ev', "Seal the Temple's Door"))))).toEqual([SARIN]);
    expect(offered(play(start(card('ev', { type: 'event', gametext: 'Replicate' }))))).toEqual([]);
    expect(offered(play(start(replicate(), { stopped: true })))).toEqual([]);
  });
});
