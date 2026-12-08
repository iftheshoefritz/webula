// Issue #2169: `?fixture=bot-tragic-turn` places Tragic Turn on Bilana System and reveals The Needs of the Many,
// "Randomly select a personnel who has [Cmd] or Science to be killed". Tragic Turn: "When a dilemma is overcome here,
// if that dilemma killed any of your personnel, randomly select a personnel attempting the mission to be killed." So
// the Resolve kills the one of the kept roll, overcomes The Needs of the Many, then kills a second.
import { botResolveOf, botResolvePressOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

describe('?fixture=bot-tragic-turn (#2169)', () => {
  const table = dealRevealFixtureWithDeck('bot-tragic-turn', true).table;

  it('deals Tragic Turn on the attempted mission and reveals The Needs of the Many', () => {
    const mission = table.missions[table.attempt!.missionIndex];
    expect(mission.mission?.placedOn?.map((c) => c.card.originalName)).toContain('Tragic Turn');
    expect(table.dilemmaStack[0].card.originalName).toContain('The Needs of the Many');
    expect(table.attempt?.revealSnapshot?.picks).toHaveLength(2);
  });

  it("previews and logs the extra kill after the dilemma's overcome", () => {
    const r = botResolveOf(table);
    if (!r.resolvable) throw new Error(r.reason);
    expect(r.preview).toBe('Kills 1; overcome; kills 1');
    const [first, second] = table.attempt!.revealSnapshot!.picks!;
    expect(r.changes).toEqual([{ op: 'kill', ids: [...first, ...second] }]);

    const press = botResolvePressOf(table);
    expect(press?.actions?.map((a) => a.kind)).toEqual(['select', 'kill', 'overcome', 'select', 'kill']);
    const game = gameReducer(initialGameState(table), press!);
    for (const id of [...first, ...second]) expect(game.table.discard.some((c) => c.id === id)).toBe(true);
    expect(game.table.missions[table.attempt!.missionIndex].underMission.at(-1)?.id).toBe(table.dilemmaStack[0].id);
    expect(logEntryText(game.log[game.log.length - 1])).toMatch(/^Resolved The Needs of the Many: /);
  });
});
