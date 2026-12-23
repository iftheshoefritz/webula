// Issue #2644 (part 19b of #2608, a batch of #2361): two interrupts of the hand that answer the end of a mission attempt,
// For Cardassia! at its completion and A British Tar at its fail.
//
// "a. … If he or she can, the mission is completed …" and "c. Active Player shows all requirements needed to complete
// the mission. If he or she cannot, all of the personnel involved are stopped and all "When . . . fail a mission
// attempt" triggers and "When . . . mission attempt fails" triggers process." (Rulebook v4, Glossary › attempting
// missions, 5, p. 16)
//
// The two cards are real rows of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { ONE_COPY_EACH_TURN } from '../../../lib/useLimit';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CARDASSIA = 'For Cardassia!';
const TAR = 'A British Tar';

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
const person = (id: string, affiliation: string, cost = 1): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Diplomacy', affiliation, cost: String(cost) });
const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return row;
};
const real = (id: string, name: string): CardInstance => ({ id, card: { ...rowOf(name), count: 1 }, face: 'up' });
const gametextOf = (name: string) => String(rowOf(name).gametext).toLowerCase();
const dilemma = (id: string) => card(id, 'dilemma', { dilemmatype: 'p' });
const planet = (id: string, points = 30) => card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: String(points) });

// A solo table: the mission `slots[i]` at slot i, the rest empty, with `hand` and a dilemma pile of three, face down.
function soloTable(slots: Partial<MissionSlot>[], hand: CardInstance[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    hand,
    drawDeck: [card('top', 'event')],
    dilemmaPile: ['pit', 'wall', 'maze'].map((id) => ({ ...dilemma(id), face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const run = (game: GameState, ...actions: GameAction[]): GameState => actions.reduce(dispatch, game);
const offersOf = (game: GameState, name: string): TriggerOffer[] => pendingTriggersOf(game).filter((o) => o.name === name);
const offerOf = (game: GameState, name: string): TriggerOffer | undefined => offersOf(game, name)[0];
const use = (game: GameState, offer: TriggerOffer | undefined): GameState => {
  if (!offer) throw new Error('no offer');
  return dispatch(game, { type: 'useTrigger', target: offer.target } as GameAction);
};
const attempt = (personnel: number, missionIndex = 0): GameAction => ({ type: 'startAttempt', missionIndex, personnel, subtract: 0 });
const complete = (missionIndex = 0): GameAction => ({ type: 'setMissionCompleted', missionIndex, completed: true });
const end: GameAction = { type: 'endAttempt' };

describe('For Cardassia! (#2644)', () => {
  const REQUIREMENT =
    'To play this interrupt, you must command three [Car] personnel. You may play only one copy of this interrupt each turn.';
  const TEXT =
    'When you complete a mission worth 30 or less points, if you have three or more personnel who cost 1 or less involved, score 10 points. Remove this interrupt from the game.';
  const cardassians = (costs: number[]) => costs.map((cost, i) => person(`c${i + 1}`, 'Cardassian', cost));
  const table = (awayTeam: CardInstance[], points = 30, hand = [real('fc', CARDASSIA)], slots: Partial<MissionSlot>[] = []) =>
    soloTable([{ mission: planet('rock', points), awayTeam }, ...slots], hand);
  const completed = (awayTeam: CardInstance[], points = 30, hand?: CardInstance[]) =>
    run(initialGameState(table(awayTeam, points, hand)), attempt(awayTeam.length), complete());

  it('quotes the card: the play requirement with its limit, and the response', () => {
    const abilities = cardDefinitionOf(CARDASSIA)!.abilities.map((a) => a.clause);
    expect(abilities).toEqual([REQUIREMENT, TEXT]);
    expect(gametextOf(CARDASSIA)).toBe(`${REQUIREMENT} ${TEXT}`.toLowerCase());
    const [row] = triggerRowsOf(CARDASSIA);
    expect([row.source, row.event.kind, row.may, row.removeFromGame, row.limit]).toEqual([
      'hand',
      'missionCompleted',
      true,
      true,
      ONE_COPY_EACH_TURN,
    ]);
  });

  it('is offered at a completion of a mission worth 30 with three involved personnel of cost 1 or less; it scores 10 and leaves the game', () => {
    const game = completed(cardassians([1, 0, 1, 3]));
    const offer = offerOf(game, CARDASSIA)!;
    expect(offer).toBeDefined();
    expect(offer.row.text).toBe(TEXT);
    const used = use(game, offer);
    expect(used.table.score).toBe(game.table.score + 10);
    expect(used.table.hand.map((c) => c.id)).not.toContain('fc');
    expect(used.table.discard.find((c) => c.id === 'fc')?.removedFromGame).toBe(true);
  });

  it('is not offered at a mission worth 35, nor with only two personnel of cost 1 or less involved', () => {
    expect(offerOf(completed(cardassians([1, 1, 1]), 35), CARDASSIA)).toBeUndefined();
    expect(offerOf(completed(cardassians([1, 1, 2, 3]), 30), CARDASSIA)).toBeUndefined();
  });

  it('does not count a cheap personnel who was not involved', () => {
    // c3 is at another mission: three [Car] personnel are commanded, two cheap ones are involved.
    const game = run(
      initialGameState(
        table(cardassians([1, 1, 4]), 30, [real('fc', CARDASSIA)], [{ mission: planet('far'), awayTeam: [person('c9', 'Cardassian', 0)] }]),
      ),
      attempt(3),
      complete(),
    );
    expect(offerOf(game, CARDASSIA)).toBeUndefined();
  });

  it('is not offered without three [Car] personnel commanded', () => {
    const team = [person('c1', 'Cardassian'), person('c2', 'Cardassian'), person('f1', 'Federation')];
    expect(offerOf(completed(team), CARDASSIA)).toBeUndefined();
  });

  it('offers no second copy in the same turn: one copy each turn', () => {
    const hand = [real('fc', CARDASSIA), real('fc2', CARDASSIA)];
    const first = run(
      initialGameState(
        table(cardassians([1, 1, 1]), 30, hand, [
          { mission: planet('far'), awayTeam: cardassians([0, 0, 0]).map((c) => ({ ...c, id: `${c.id}b` })) },
        ]),
      ),
      attempt(3),
      complete(),
    );
    expect(offersOf(first, CARDASSIA)).toHaveLength(2);
    const used = use(first, offerOf(first, CARDASSIA));
    expect(offersOf(used, CARDASSIA)).toHaveLength(0);
    const again = run(used, attempt(3, 1), complete(1));
    expect(offersOf(again, CARDASSIA)).toHaveLength(0);
  });
});

describe('A British Tar (#2644)', () => {
  const TEXT =
    "When you fail a mission attempt that you began with nine or more personnel, if there are no dilemmas beneath that mission, place the top two cards of the opponent on your left's dilemma pile face up beneath that mission.";
  const people = (n: number) => Array.from({ length: n }, (_, i) => person(`p${i + 1}`, 'Federation'));
  const table = (n: number, underMission: CardInstance[] = []) =>
    soloTable([{ mission: planet('rock'), awayTeam: people(n), underMission }], [real('tar', TAR)]);
  const failed = (n: number, underMission: CardInstance[] = []) => run(initialGameState(table(n, underMission)), attempt(n), end);

  it('quotes the card, an optional offer from the hand at a fail', () => {
    expect(gametextOf(TAR)).toBe(TEXT.toLowerCase());
    const offer = offerOf(failed(9), TAR)!;
    expect(offer).toBeDefined();
    expect(offer.row.text).toBe(TEXT);
    expect(offer.row.may).toBe(true);
    expect(offer.event).toMatchObject({ kind: 'attemptFailed', missionIndex: 0, began: 9 });
  });

  it('places the top two dilemmas of the pile face up beneath the failed mission, and goes to the discard pile', () => {
    const game = failed(9);
    const used = use(game, offerOf(game, TAR));
    const under = used.table.missions[0].underMission;
    expect(under.map((c) => c.id)).toEqual(['pit', 'wall']);
    expect(under.every((c) => c.face === 'up')).toBe(true);
    expect(used.table.dilemmaPile.map((c) => c.id)).toEqual(['maze']);
    expect(used.table.discard.map((c) => c.id)).toContain('tar');
    expect(used.log.flatMap((e) => logEntryText(e)).join(' ')).toContain('placed pit and wall beneath rock');
  });

  it('is not offered at an attempt begun with eight, even with nine present', () => {
    // p9 is stopped as the attempt begins, so eight begin it; unstopped later, nine attempt.
    const stopped = soloTable(
      [{ mission: planet('rock'), awayTeam: people(9).map((c) => (c.id === 'p9' ? { ...c, stopped: true } : c)) }],
      [real('tar', TAR)],
    );
    const joined = run(initialGameState(stopped), attempt(8), { type: 'setStopped', ids: ['p9'], stopped: false }, end);
    expect(offerOf(joined, TAR)).toBeUndefined();
    expect(offerOf(failed(8), TAR)).toBeUndefined();
  });

  it('is not offered with a dilemma already beneath that mission, but is with another card there', () => {
    expect(offerOf(failed(9, [dilemma('old')]), TAR)).toBeUndefined();
    expect(offerOf(failed(9, [card('note', 'event')]), TAR)).toBeDefined();
  });

  it('is not offered at a completion', () => {
    expect(offerOf(run(initialGameState(table(9)), attempt(9), complete()), TAR)).toBeUndefined();
  });
});
