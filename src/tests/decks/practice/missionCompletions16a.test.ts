// Issue #2822 (part of #2775): completion effects of missions.
//
// Each trigger is of step 5.d (Rulebook v4, Glossary › attempting missions, p. 16). The mission under test is its real
// row of the card data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { removedFromGameEventsOf } from '../../../app/decks/practice/game/events/cardVerbs';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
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
const person = (id: string, skills = 'Honor', extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills, affiliation: 'Federation', species: 'Human', ...extra });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const weapon = (id: string) => card(id, 'equipment', { keywords: 'Hand Weapon.' });
const ship = (id: string, crew: CardInstance[]): CardInstance => ({ ...card(id, 'ship'), crew });
const tableOf = (slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
  ...extra,
});

const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
// An attempt at slot 0 by its away team, or by the crew of its first ship, then the completion.
function completed(table: TableState): GameState {
  const [first] = table.missions[0].ships;
  const started = send(initialGameState(table), {
    type: 'startAttempt',
    missionIndex: 0,
    ...(first ? { shipId: first.id } : {}),
    personnel: (first?.crew ?? table.missions[0].awayTeam).length,
    subtract: 0,
  });
  return send(started, { type: 'setMissionCompleted', missionIndex: 0, completed: true });
}
const offerOf = (game: GameState, title: string) => pendingTriggersOf(game).find((o) => o.name === title);
// The trigger used, then its pending stage with `input`.
const used = (game: GameState, title: string): GameState => send(game, { type: 'useTrigger', target: offerOf(game, title)!.target });
const stage = (game: GameState, input: Record<string, unknown>): GameState => send(game, { type: 'effectStep', ...input } as GameAction);
const ids = (cards: CardInstance[]) => cards.map((c) => c.id);
const lastLog = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('Cardassian Outskirts Kressari Rendezvous (#2822)', () => {
  const NAME = 'Cardassian Outskirts Kressari Rendezvous';
  const at = (crew: CardInstance[], other: CardInstance[] = []) =>
    completed(tableOf([{ mission: real('m', NAME), ships: [ship('s1', crew), ship('s2', other)] }]));

  it('places up to three Hand Weapons aboard the completing ship in the discard pile and scores 5 for each', () => {
    const game = at([person('a'), weapon('w1'), weapon('w2'), card('pad', 'equipment')], [person('b'), weapon('w3')]);
    expect(offerOf(game, NAME)!.row.may).toBe(true);
    const open = used(game, NAME);
    // Not a Hand Weapon aboard another ship, and no other equipment.
    expect(stage(open, { ids: ['w3'] })).toBe(open);
    expect(stage(open, { ids: ['pad'] })).toBe(open);
    const done = stage(open, { ids: ['w1', 'w2'] });
    expect(ids(done.table.discard).sort()).toEqual(['w1', 'w2']);
    expect(done.table.score - game.table.score).toBe(10);
    expect(lastLog(done)).toContain('placed w1 and w2 in the discard pile, scored 10 points');
    expect(isRecordEntry(done.log[done.log.length - 1])).toBe(true);
    expect(pendingTriggersOf(done)).toEqual([]);
  });

  it('takes no more than three', () => {
    const open = used(at([person('a'), ...['w1', 'w2', 'w3', 'w4'].map(weapon)]), NAME);
    expect(stage(open, { ids: ['w1', 'w2', 'w3', 'w4'] })).toBe(open);
    expect(stage(open, { ids: ['w1', 'w2', 'w3'] }).table.score).toBe(15);
  });

  it('is offered nothing with no Hand Weapon aboard the completing ship', () => {
    expect(offerOf(at([person('a')], [person('b'), weapon('w3')]), NAME)).toBeUndefined();
  });
});

describe('Beta Cassius Treat Plague Ship (#2822)', () => {
  const NAME = 'Beta Cassius Treat Plague Ship';
  const at = (crew: CardInstance[], other: CardInstance[] = []) =>
    completed(tableOf([{ mission: real('m', NAME), ships: [ship('s1', crew), ship('s2', other)] }]));

  it('places one Medical personnel at the mission, of any ship there, in the discard pile, and no kill', () => {
    const game = at([person('med', 'Medical'), person('off', 'Officer')], [person('doc', 'Biology Medical')]);
    expect(offerOf(game, NAME)!.row.may).toBe(false);
    const open = used(game, NAME);
    expect(stage(open, { ids: [] })).toBe(open);
    expect(stage(open, { ids: ['off'] })).toBe(open);
    expect(stage(open, { ids: ['med', 'doc'] })).toBe(open);
    const done = stage(open, { ids: ['doc'] });
    expect(ids(done.table.discard)).toEqual(['doc']);
    expect(done.table.score).toBe(game.table.score);
    expect(lastLog(done)).toContain('placed doc in the discard pile');
    expect(lastLog(done)).not.toContain('killed');
  });

  it('opens nothing with no Medical personnel there', () => {
    expect(offerOf(at([person('off', 'Officer')]), NAME)).toBeUndefined();
  });
});

describe('Miesiac Purchase Moon (#2822)', () => {
  const NAME = 'Miesiac Purchase Moon';
  const FERENGINAR = 'Ferenginar Financial Hub';
  const at = (team: CardInstance[], hq: CardInstance | null) =>
    completed(
      tableOf([{ mission: real('m', NAME), awayTeam: team }, { mission: hq }], { hand: [card('h1', 'event'), card('h2', 'event')] }),
    );
  const four = () => [person('q', 'Acquisition Acquisition'), person('r', 'Acquisition'), person('n', 'Acquisition')];

  it('places a card from hand beneath Ferenginar when the personnel completing it have 4 Acquisition', () => {
    const game = at(four(), real('hq', FERENGINAR));
    expect(offerOf(game, NAME)!.row.may).toBe(true);
    const done = stage(used(game, NAME), { ids: ['h2'] });
    expect(ids(done.table.missions[1].underMission)).toEqual(['h2']);
    expect(ids(done.table.hand)).toEqual(['h1']);
  });

  it('is offered nothing with 3 Acquisition, or with no Ferenginar', () => {
    expect(offerOf(at(four().slice(0, 2), real('hq', FERENGINAR)), NAME)).toBeUndefined();
    expect(offerOf(at(four(), null), NAME)).toBeUndefined();
  });
});

describe('Nudios Reestablish Neural Cooperative (#2822)', () => {
  const NAME = 'Nudios Reestablish Neural Cooperative';
  it('places up to three Borg of the discard pile on the bottom of the deck, in the order picked', () => {
    const borg = (id: string) => person(id, 'Honor', { species: 'Borg', affiliation: 'Borg' });
    const game = completed(
      tableOf([{ mission: real('m', NAME), awayTeam: [person('a')] }], {
        discard: [borg('b1'), person('hum'), borg('b2'), borg('b3'), borg('b4')],
        drawDeck: [card('d1', 'event')],
      }),
    );
    expect(offerOf(game, NAME)!.row.may).toBe(true);
    const open = used(game, NAME);
    expect(stage(open, { ids: ['hum'] })).toBe(open);
    expect(stage(open, { ids: ['b1', 'b2', 'b3', 'b4'] })).toBe(open);
    const done = stage(open, { ids: ['b3', 'b1', 'b2'] });
    expect(ids(done.table.drawDeck)).toEqual(['d1', 'b3', 'b1', 'b2']);
    expect(ids(done.table.discard)).toEqual(['hum', 'b4']);
  });
});

describe('Pullock V Off-World Raid (#2822)', () => {
  const NAME = 'Pullock V Off-World Raid';
  it('shuffles each Assault event and each Hand Weapon of the discard pile into the deck', () => {
    const game = completed(
      tableOf([{ mission: real('m', NAME), awayTeam: [person('a')] }], {
        discard: [
          card('as', 'event', { keywords: 'Assault. Maneuver.' }),
          card('in', 'interrupt', { keywords: 'Assault.' }),
          weapon('w1'),
          card('ev', 'event'),
        ],
        drawDeck: [card('d1', 'event')],
      }),
    );
    expect(offerOf(game, NAME)!.row.may).toBe(true);
    const done = stage(used(game, NAME), { ids: ['as', 'w1'] });
    expect(ids(done.table.drawDeck).sort()).toEqual(['as', 'd1', 'w1']);
    expect(ids(done.table.discard)).toEqual(['in', 'ev']);
    expect(lastLog(done)).toContain('shuffled');
  });
});

describe('Torga IV Strained Negotiations (#2822)', () => {
  const NAME = 'Torga IV Strained Negotiations';
  it.each([
    [0, 25],
    [1, 15],
  ])('option %i takes a score of 20 to %i', (option, score) => {
    const game = completed(tableOf([{ mission: real('m', NAME), awayTeam: [person('a')] }], { score: 20 }));
    expect(offerOf(game, NAME)!.row.may).toBe(false);
    let done = stage(used(game, NAME), { option });
    if (done.table.score === 20) done = stage(done, {});
    expect(done.table.score).toBe(score);
  });
});

describe('Sha Ka Ree Quest for Infinite Knowledge (#2822)', () => {
  const NAME = 'Sha Ka Ree Quest for Infinite Knowledge';
  const at = (discard: CardInstance[]) =>
    used(completed(tableOf([{ mission: real('m', NAME), awayTeam: [person('a')] }], { discard })), NAME);

  it('removes a ship of the discard pile from the game, and keeps the worth of the mission', () => {
    const open = at([card('s', 'ship'), card('e', 'event')]);
    expect(stage(open, { option: 0, ids: ['e'] })).toBe(open);
    expect(stage(open, { option: 0 })).toBe(open);
    const done = stage(open, { option: 0, ids: ['s'] });
    expect(done.table.discard.find((c) => c.id === 's')!.removedFromGame).toBe(true);
    expect(lastLog(done)).toContain('removed s from the game');
    const entry = done.log[done.log.length - 1];
    expect(isRecordEntry(entry)).toBe(true);
    const effect = entry.kind === 'triggerUsed' ? entry.effect : null;
    expect(removedFromGameEventsOf(done.table, effect)).toMatchObject([{ kind: 'removedFromGame', cards: [{ id: 's' }] }]);
    expect(done.table.score).toBe(0);
  });

  it('without a ship, only the lower worth is left, which the player scores by hand', () => {
    const open = at([card('e', 'event')]);
    expect(stage(open, { option: 0, ids: [] })).toBe(open);
    const done = stage(open, { option: 1 });
    expect(lastLog(done)).toContain('chose to make this mission worth 10 less points (add 40 to your score, not 50)');
    expect(done.table.score).toBe(0);
    expect(done.table.discard).toEqual(open.table.discard);
  });
});

describe('The Celestial Temple Seek Prophetic Guidance (#2822)', () => {
  const NAME = 'The Celestial Temple Seek Prophetic Guidance';
  it('downloads up to two Orb or Prophet cards of different titles', () => {
    const keyed = (id: string, title: string, keywords: string) => card(id, 'event', { title, name: title, originalName: title, keywords });
    const game = completed(
      tableOf([{ mission: real('m', NAME), ships: [ship('s1', [person('a')])] }], {
        drawDeck: [
          keyed('o1', 'Orb One', 'Artifact. Orb.'),
          keyed('o2', 'Orb One', 'Artifact. Orb.'),
          keyed('p', 'Vision', 'Prophet.'),
          keyed('x', 'Other', ''),
        ],
      }),
    );
    expect(offerOf(game, NAME)!.row.may).toBe(true);
    const open = used(game, NAME);
    expect(stage(open, { ids: ['o1', 'o2'] })).toBe(open);
    expect(stage(open, { ids: ['o1', 'x'] })).toBe(open);
    const done = stage(open, { ids: ['o1', 'p'] });
    expect(ids(done.table.hand).sort()).toEqual(['o1', 'p']);
  });
});
