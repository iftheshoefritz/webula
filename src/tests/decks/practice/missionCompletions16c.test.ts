// Issue #2825 (part of #2775): conditions on whether a mission can be completed.
//
// "Active Player shows all requirements needed to complete the mission. If he or she cannot, all of the personnel
// involved are stopped" (Rulebook v4, Glossary › attempting missions, 5.c, p. 16): a mission whose completion is
// forbidden is not completed by the attempt, which fails at 5.c. The missions under test are their real rows of the card
// data; every other card is invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import {
  attemptCompletionRefusedOf,
  completionEffectOf,
  completionForbiddenOf,
  scoreHolds,
} from '../../../app/decks/practice/completionEffects';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { abilityOf, missionModelOf } from '../../../lib/missionModels';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const VOLAN = 'Volan III Investigate Maquis Activity';
const CLAUSE = 'You cannot complete this mission if your [Maq] personnel is on this planet.';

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
// An invented personnel; an affiliation is not an icon (#2739), so a [Maq] personnel has the card icon.
const person = (id: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', {
    integrity: '9',
    cunning: '9',
    strength: '9',
    skills: 'Diplomacy 2 Leadership',
    affiliation: 'Bajoran',
    species: 'Bajoran',
    ...extra,
  });
const maquis = (id: string, extra: Record<string, unknown> = {}) => person(id, { icons: '[Maq]', ...extra });
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const ship = (id: string, crew: CardInstance[]): CardInstance => ({ ...card(id, 'ship'), crew });
const tableOf = (slots: Partial<MissionSlot>[]): TableState => ({
  ...initialTableState,
  segment: 'orders',
  missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
});
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const attempting = (table: TableState): GameState =>
  send(initialGameState(table), { type: 'startAttempt', missionIndex: 0, personnel: table.missions[0].awayTeam.length, subtract: 0 });
const lastLog = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

describe('Volan III Investigate Maquis Activity (#2825)', () => {
  const at = (awayTeam: CardInstance[], ships: CardInstance[] = []) => tableOf([{ mission: real('m', VOLAN), awayTeam, ships }]);

  it('models the clause as a condition of its row, not of its name', () => {
    expect(abilityOf(missionModelOf(VOLAN), 'noComplete')).toEqual({
      trigger: 'noComplete',
      text: CLAUSE,
      forbid: { kind: 'awayTeamAny', icon: '[maq]' },
    });
    // The same printed clause on other missions is the same row.
    for (const name of ['Dorvan V Evacuate Colony', 'Aramis VI Search and Rescue']) {
      expect(abilityOf(missionModelOf(name), 'noComplete')?.forbid).toEqual({ kind: 'awayTeamAny', icon: '[maq]' });
      expect(completionForbiddenOf(tableOf([{ mission: real('m', name), awayTeam: [maquis('q')] }]), 0)).toBe(CLAUSE);
    }
  });

  it('forbids the completion while a [Maq] personnel of the away team is on the planet, stopped too', () => {
    expect(completionForbiddenOf(at([person('a'), maquis('q')]), 0)).toBe(CLAUSE);
    expect(completionForbiddenOf(at([person('a'), { ...maquis('q'), stopped: true }]), 0)).toBe(CLAUSE);
  });

  it('does not forbid it with no [Maq] personnel on the planet, nor for one aboard a ship there', () => {
    expect(completionForbiddenOf(at([person('a')]), 0)).toBeUndefined();
    expect(completionForbiddenOf(at([person('a')], [ship('s', [maquis('q')])]), 0)).toBeUndefined();
    // A [Maq] affiliation name with no icon is not the icon (#2739).
    expect(completionForbiddenOf(at([person('a', { affiliation: 'Non-Aligned' })]), 0)).toBeUndefined();
  });

  it('refuses the completion only in an attempt in progress there: by hand outside one is the player’s own call', () => {
    const table = at([person('a'), maquis('q')]);
    expect(attemptCompletionRefusedOf(table, 0)).toBeUndefined();
    expect(attemptCompletionRefusedOf(attempting(table).table, 0)).toBe(CLAUSE);
  });

  it('fails the attempt at 5.c: Attempt done stops the personnel involved, and the log says why', () => {
    const game = attempting(at([person('a'), maquis('q')]));
    const done = send(game, { type: 'endAttempt' });
    expect(done.table.missions[0].completed).toBeFalsy();
    expect(done.table.missions[0].awayTeam.every((c) => c.stopped)).toBe(true);
    expect(lastLog(done)).toBe(`Failed the attempt at ${VOLAN} (${CLAUSE}); stopped a and q`);
  });

  it('keeps its score when the mission is completed with no [Maq] personnel there', () => {
    const table = at([person('a')]);
    expect(attemptCompletionRefusedOf(attempting(table).table, 0)).toBeUndefined();
    const effect = completionEffectOf(table, 0)!;
    expect(effect.points).toBe(5);
    expect(scoreHolds(table, 0, effect)).toBe(true);
  });
});
