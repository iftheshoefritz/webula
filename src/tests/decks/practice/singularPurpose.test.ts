// Issue #3276: Singular Purpose, "To play this event, you must command three [Car] personnel or six Holograms. Plays in
// your core. When you play this event, name a personnel. When a player completes a mission involving that named
// personnel, destroy this event to remove that personnel from the game." The use fixes "that personnel" from the
// completion's involved cards before the destroy, which clears the name, is paid.
//
// Singular Purpose is a real row of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { pendingPlayEffectOf, pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { ruleWarningsOf } from '../../../app/decks/practice/playRules';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TITLE = 'Singular Purpose';
const PLAY = 'To play this event, you must command three [Car] personnel or six Holograms.';
const NAME = 'When you play this event, name a personnel.';
const REMOVE =
  'When a player completes a mission involving that named personnel, destroy this event to remove that personnel from the game.';

const real = (id: string, more: Partial<CardInstance> = {}): CardInstance => {
  const row = cardData.find((r) => r.originalName === TITLE);
  if (!row) throw new Error(`no row ${TITLE}`);
  return { id, card: { ...row, count: 1 }, face: 'up', ...more };
};
const person = (id: string, name: string, row: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation: 'federation',
    species: 'Human',
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: 'Geology',
    ...row,
  } as CardInstance['card'],
  face: 'up',
});
const planet = (id: string, skills: string): CardInstance => ({
  ...person(id, id, { type: 'mission', missiontype: 'p', quadrant: 'a', points: '30', skills }),
});
const car = (id: string) => person(id, `Invented Cardassian ${id}`, { icons: '[Car]', affiliation: 'cardassian' });
const holo = (id: string) => person(id, `Invented Hologram ${id}`, { species: 'Hologram' });

function table(over: Partial<TableState>, awayTeam: CardInstance[], elsewhere: CardInstance[] = []): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? planet('rock', 'Geology') : i === 1 ? planet('far', 'Medical') : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : i === 1 ? elsewhere : [],
      underMission: [],
    })),
    ...over,
  };
}
const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const ids = (cards: readonly CardInstance[]) => cards.map((c) => c.id);
const inPlay = (game: GameState) => game.table.missions.flatMap((m) => ids(m.awayTeam));

// Data (d1) and a second Data (d2) may be involved; Ann (ann) is at another mission. Singular Purpose is in the core,
// naming `named`.
const team = [person('d1', 'Data'), person('x1', 'Invented Other')];
const completed = (named: string | undefined, awayTeam = team): GameState =>
  run(
    initialGameState(table({ core: [real('sp', named ? { named } : {})] }, awayTeam, [person('ann', 'Ann', { skills: 'Medical' })])),
    { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 },
    { type: 'setMissionCompleted', missionIndex: 0, completed: true },
  );
const offersOf = (game: GameState) => pendingTriggersOf(game).filter((o) => o.name === TITLE);
const use = (game: GameState, subject?: string): GameState => {
  const [offer] = offersOf(game);
  if (!offer) throw new Error('no offer');
  const used = dispatch(game, { type: 'useTrigger', target: offer.target, ...(subject ? { subject } : {}) });
  return pendingTriggerOf(used) ? dispatch(used, { type: 'effectStep' }) : used;
};

describe(`${TITLE} (#3276)`, () => {
  it('quotes its clauses: the play requirement, the name and the removal', () => {
    const abilities = cardDefinitionOf(TITLE)!.abilities;
    expect(abilities.map((a) => a.clause)).toEqual([PLAY, NAME, REMOVE]);
    expect(abilities[2].opens).toEqual({ when: 'mission.completed' });
    const text = String(real('x').card.gametext).toLowerCase();
    for (const clause of [PLAY, NAME, REMOVE]) expect(text).toContain(clause.toLowerCase());
  });

  it('warns unless the player commands three [Car] personnel or six Holograms', () => {
    const warns = (awayTeam: CardInstance[]) => {
      const t = table({ segment: 'playAndDraw', hand: [real('sp')] }, awayTeam);
      return ruleWarningsOf(t, t.hand[0], 'core', true).length > 0;
    };
    const cars = ['c1', 'c2', 'c3'].map(car);
    const holos = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map(holo);
    expect(warns(cars)).toBe(false);
    expect(warns(holos)).toBe(false);
    expect(warns(cars.slice(0, 2))).toBe(true);
    expect(warns(holos.slice(0, 5))).toBe(true);
    // The two counts do not add up.
    expect(warns([...cars.slice(0, 2), ...holos.slice(0, 5)])).toBe(true);
  });

  it('asks for the name of a personnel as it is played, and keeps it on the event', () => {
    const game = run(initialGameState(table({ segment: 'playAndDraw', hand: [real('sp')] }, ['c1', 'c2', 'c3'].map(car))), {
      type: 'move',
      id: 'sp',
      to: 'core',
    });
    expect(ids(game.table.core)).toEqual(['sp']);
    expect(pendingPlayEffectOf(game)?.stage.lead.kind).toBe('nameCard');
    const named = dispatch(game, { type: 'effectStep', name: 'Data' });
    expect(pendingPlayEffectOf(named)).toBeNull();
    expect(named.table.core[0].named).toBe('Data');
  });

  it('on a completion involving the named personnel, destroys the event and removes that personnel from the game', () => {
    const game = completed('data');
    const [offer] = offersOf(game);
    expect(offer.row.may).toBe(false);
    const done = use(game);
    expect(pendingTriggerOf(done)).toBeNull();
    expect(ids(done.table.core)).toEqual([]);
    expect(inPlay(done)).not.toContain('d1');
    const discard = (id: string) => done.table.discard.find((c) => c.id === id);
    expect(discard('sp')?.removedFromGame).toBeFalsy();
    expect(discard('d1')?.removedFromGame).toBe(true);
    expect(done.log.map(logEntryText).join('\n')).toMatch(/removed Data from the game/);
  });

  it('offers nothing on a completion without the named personnel, and the event stays with its name', () => {
    for (const game of [completed('Ann'), completed(undefined)]) {
      expect(offersOf(game)).toEqual([]);
      expect(game.table.core.map((c) => [c.id, c.named])).toEqual([['sp', game.table.core[0].named]]);
    }
    expect(completed('Ann').table.core[0].named).toBe('Ann');
  });

  it('with two involved copies of the title, the player picks which one', () => {
    const game = completed('Data', [...team, person('d2', 'Data')]);
    const done = use(game, 'd2');
    expect(inPlay(done)).toContain('d1');
    expect(done.table.discard.find((c) => c.id === 'd2')?.removedFromGame).toBe(true);
  });

  it('undo puts back both cards, the event with its name', () => {
    const game = completed('Data');
    const undone = dispatch(use(game), { type: 'undo' } as GameAction);
    expect(undone.table.core.map((c) => [c.id, c.named])).toEqual([['sp', 'Data']]);
    expect(inPlay(undone)).toContain('d1');
    expect(undone.table.discard.map((c) => c.id)).not.toContain('d1');
  });
});
