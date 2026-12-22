// Issue #2452: a take of command gives `commandLost`, and only a take of command does. Rulebook v4, Play and Draw Cards ›
// Important Game Terms, p. 9: "It is possible for an opponent to take command of one of your cards during a game.";
// Glossary › stopped, p. 19: "When your card is stopped, you do not "lose command" of that card."
import { BOT_REVEAL_FIXTURES, botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import type { RecordEntry } from '../../../app/decks/practice/game/record/entries';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { STEP_OF_EVENT, eventSubjects } from '../../../lib/triggers/model';
import { dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

describe('?fixture=bot-space-seed (#2452)', () => {
  it('reveals Space Seed at Moab IV, whose Resolve takes command of the kept roll of 2 and gives one commandLost', () => {
    expect(BOT_REVEAL_FIXTURES['bot-space-seed']).toMatchObject({ title: 'Space Seed', collectorsInfo: '41V003', awayTeamSlot: 0 });
    const { table } = dealRevealFixtureWithDeck('bot-space-seed', true);
    const top = table.dilemmaStack[0];
    expect(top.face).toBe('up');
    expect(top.card.originalName).toContain('Space Seed');
    expect(table.attempt?.missionIndex).toBe(0);
    // The three Marris are stopped, so the team misses the "unless" (3 Security).
    expect(table.missions[0].awayTeam.filter((c) => c.stopped).map((c) => c.card.originalName)).toEqual(['Marris', 'Marris', 'Marris']);

    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.preview).not.toBe('No effect');
    expect(r.preview).not.toMatch(/overcome/i);
    const taken = r.changes.filter((c) => c.op === 'takeCommand').flatMap((c) => c.ids);
    expect(taken).toHaveLength(2);

    const game = gameReducer(initialGameState(table), {
      type: 'resolveDilemma',
      dilemmaId: top.id,
      dilemma: 'Space Seed',
      changes: r.changes,
      notes: r.notes,
      move: r.move,
    });
    expect(game.table.missions[0].awayTeam.some((c) => taken.includes(c.id))).toBe(false);
    expect((game.table.botCommanded ?? []).map((c) => [c.id, c.commander])).toEqual(taken.map((id) => [id, 'bot']));
    expect(game.table.botBrig ?? []).toEqual([]);
    const entry = game.log[game.log.length - 1];
    expect(logEntryText(entry)).toMatch(/taken command of by the bot/);

    const lost = gameEventsOf(entry, game.table).filter((e) => e.kind === 'commandLost');
    expect(lost).toHaveLength(1);
    expect(lost[0]).toMatchObject({
      kind: 'commandLost',
      byDilemma: true,
      dilemma: { id: top.id, name: 'Space Seed' },
      owner: 'bot',
      step: STEP_OF_EVENT.commandLost,
    });
    expect(eventSubjects(lost[0]).map((c) => c.id)).toEqual(taken);
  });
});

describe('?fixture=bot-bio-neural (#2459)', () => {
  it('reveals Bio-neural Computer Core at Bilana System, whose Resolve takes command of two and gives one commandLost', () => {
    expect(BOT_REVEAL_FIXTURES['bot-bio-neural']).toMatchObject({ title: 'Bio-neural Computer Core', collectorsInfo: '9R001' });
    const { table } = dealRevealFixtureWithDeck('bot-bio-neural', true);
    const top = table.dilemmaStack[0];
    expect(top.card.originalName).toContain('Bio-neural Computer Core');
    const missionIndex = table.attempt!.missionIndex;

    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.preview).toBe('Takes command of 2');
    expect(r.changes.some((c) => c.op === 'stop')).toBe(false);
    const taken = r.changes.filter((c) => c.op === 'takeCommand').flatMap((c) => c.ids);
    expect(taken).toHaveLength(2);

    const game = gameReducer(initialGameState(table), {
      type: 'resolveDilemma',
      dilemmaId: top.id,
      dilemma: 'Bio-neural Computer Core',
      changes: r.changes,
      notes: r.notes,
      move: r.move,
    });
    const ship = game.table.missions[missionIndex].ships.flatMap((s) => s.crew ?? []);
    expect(ship.some((c) => taken.includes(c.id))).toBe(false);
    expect((game.table.botCommanded ?? []).map((c) => [c.id, c.commander])).toEqual(taken.map((id) => [id, 'bot']));
    const entry = game.log[game.log.length - 1];
    expect(logEntryText(entry)).toMatch(/taken command of by the bot/);
    const lost = gameEventsOf(entry, game.table).filter((e) => e.kind === 'commandLost');
    expect(lost).toHaveLength(1);
    expect(eventSubjects(lost[0]).map((c) => c.id)).toEqual(taken);
  });
});

describe('commandLost from the ops of a dilemma entry (#2452)', () => {
  const { table } = dealRevealFixtureWithDeck('bot-space-seed', true);
  const name = table.missions[0].awayTeam[0].card.originalName;
  const entryOf = (op: string) =>
    ({ kind: 'dilemmaResolved', dilemma: 'Invented Dilemma', dilemmaId: 'd1', ops: [{ op, cards: [name] }] }) as unknown as RecordEntry;

  it.each(['stop', 'kill', 'remove', 'brig'])('gives none for a %s', (op) => {
    expect(gameEventsOf(entryOf(op), table).some((e) => e.kind === 'commandLost')).toBe(false);
  });

  it('gives one for a takeCommand, caused by the bot', () => {
    expect(gameEventsOf(entryOf('takeCommand'), table).filter((e) => e.kind === 'commandLost')).toMatchObject([
      { cards: [{ name }], dilemma: { id: 'd1', name: 'Invented Dilemma' }, owner: 'bot' },
    ]);
  });
});

// #2626: two copies of one personnel in one op name two cards, in the table's order, with no chance in it.
describe('two copies of one personnel in a dilemma op (#2626)', () => {
  const { table } = dealRevealFixtureWithDeck('bot-space-seed', true);
  const team = table.missions[0].awayTeam;
  // The fixture stops three Marris at Moab IV.
  const name = 'Marris';
  const copies = team.filter((c) => c.card.originalName === name);
  const two = copies.slice(0, 2);
  const rest = team.filter((c) => !two.includes(c));
  const at = (place: 'awayTeam' | 'discard' | 'botBrig' | 'botCommanded') => {
    const missions = table.missions.map((s, i) => (i === 0 ? { ...s, awayTeam: place === 'awayTeam' ? two : rest } : s));
    return place === 'awayTeam' ? { ...table, missions } : { ...table, missions, [place]: two };
  };
  const entryOf = (op: string, cards: string[]) =>
    ({ kind: 'dilemmaResolved', dilemma: 'Invented Dilemma', dilemmaId: 'd1', ops: [{ op, cards }] }) as unknown as RecordEntry;

  it('the fixture holds three copies of one personnel', () => {
    expect(copies).toHaveLength(3);
  });

  it.each([
    ['takeCommand', 'commandLost', 'botCommanded'],
    ['stop', 'stopped', 'awayTeam'],
    ['kill', 'killed', 'discard'],
    ['brig', 'brigged', 'botBrig'],
  ] as const)('a %s of both gives a %s event that holds both ids', (op, kind, place) => {
    const events = gameEventsOf(entryOf(op, [name, name]), at(place)).filter((e) => e.kind === kind);
    expect(events).toHaveLength(1);
    expect(eventSubjects(events[0]).map((c) => c.id)).toEqual(two.map((c) => c.id));
  });

  it('one name of two copies still gives the last copy', () => {
    const [lost] = gameEventsOf(entryOf('takeCommand', [name]), at('botCommanded')).filter((e) => e.kind === 'commandLost');
    expect(eventSubjects(lost).map((c) => c.id)).toEqual([two[1].id]);
  });
});
