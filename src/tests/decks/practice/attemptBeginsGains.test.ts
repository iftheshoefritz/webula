// Issue #2949 (7b-1 of #2766): gains of the start of an attempt, "your personnel begin a mission attempt" (Rulebook v4,
// Glossary › attempting missions, p. 16), that last until the end of the attempt (`Attempt.timed`) or of the turn
// (`turnTimed`). The four cards are their real rows of the card data; every other card is invented.
import { renderHook } from '@testing-library/react';
import { skillsNowOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type MissionSlot,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { tableViewOf } from '../../../app/decks/practice/tableView';
import { pendingTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { SKILLS } from '../../../lib/missionRequirements';
import { keywordsOf } from '../../../lib/modifiers';
import { personnel } from '../../../lib/tableView';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const HOSHI = 'Hoshi Sato Damaged Linguist';
const JANEWAY = 'Kathryn Janeway Mostly Assimilated';
const ARRIDOR = 'Arridor "Great Sage"';
const TLES = "T'Les Syrrannite";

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
const person = (id: string, extra: Record<string, unknown> = {}): CardInstance =>
  card(id, 'personnel', {
    integrity: '5',
    cunning: '5',
    strength: '5',
    skills: 'Physics',
    affiliation: 'Federation',
    species: 'Human',
    ...extra,
  });
const real = (title: string, id: string): CardInstance => {
  // The fixture's rows keep the doubled quotes of the TSV: Arridor ""Great Sage"".
  const unquoted = (v: unknown) => (typeof v === 'string' ? v.replace(/""/g, '"') : v);
  const found = cardData.find((r) => unquoted(r.originalName) === title);
  if (!found) throw new Error(`no row ${title}`);
  const row = Object.fromEntries(Object.entries(found).map(([k, v]) => [k, unquoted(v)]));
  return { id, card: { ...row, count: 1 } as CardInstance['card'], face: 'up' };
};
const mission = (id: string, extra: Record<string, unknown> = {}) =>
  card(id, 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics', keywords: '', ...extra });

function soloTable(slots: Partial<MissionSlot>[], extra: Partial<TableState> = {}): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({ mission: null, ships: [], awayTeam: [], underMission: [], ...slots[i] })),
    ...extra,
  };
}

const dispatch = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offerOf = (game: GameState, name: string): TriggerOffer | undefined =>
  pendingTriggersOf(game).find((o) => o.name === name && o.row.event.kind === 'attemptStarted');

/** An attempt of the away team `team` at the mission `at` of slot 0, with `extra` on the table. */
function started(at: CardInstance, team: CardInstance[], extra: Partial<TableState> = {}): GameState {
  const game = initialGameState(soloTable([{ mission: at, awayTeam: team }], extra));
  return dispatch(game, { type: 'startAttempt', missionIndex: 0, personnel: team.length, subtract: 0 });
}
const ended = (game: GameState): TableState => tableReducer(game.table, { type: 'endAttempt' });

const panelOf = (game: GameState) => {
  const send = jest.fn();
  const { result } = renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: send,
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  );
  return { send, result };
};

describe('Hoshi Sato Damaged Linguist (#2949)', () => {
  // "When this personnel begins a mission attempt at a Region: Delphic Expanse mission, she may gain a skill from a
  // non-Human present until the end of the mission attempt."
  const delphic = mission('m0', { keywords: 'Region: Delphic Expanse.' });
  const vulcan = person('v1', { species: 'Vulcan', skills: 'Astrometrics Honor' });
  const xindi = person('x1', { species: 'Xindi', skills: 'Medical' });

  it('is a "may" offer at a Delphic Expanse mission; she gains a picked skill of the named non-Human for the attempt', () => {
    const game = started(delphic, [real(HOSHI, 'h'), person('human'), vulcan, xindi]);
    const offer = offerOf(game, HOSHI)!;
    expect(offer.row.may).toBe(true);
    // A Human is not offered as the subject.
    expect(dispatch(game, { type: 'useTrigger', target: offer.target, subject: 'human' })).toBe(game);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target, subject: 'v1' });
    expect(used).not.toBe(game);
    // A skill the named personnel does not have is refused.
    expect(dispatch(used, { type: 'effectStep', skill: 'Medical' })).toBe(used);
    const gained = dispatch(used, { type: 'effectStep', skill: 'Honor' });
    expect(gained.table.attempt!.timed).toEqual([expect.objectContaining({ targetId: 'h', sourceId: 'h', skills: ['Honor'] })]);
    expect(gained.table.turnTimed ?? []).toEqual([]);
    expect(skillsNowOf(gained.table, 'h')).toContain('Honor');
    expect(gameLogText(gained.log)).toMatch(/made Hoshi Sato.* gain Honor from v1/i);
    // The end of the attempt clears it.
    expect(skillsNowOf(ended(gained), 'h')).not.toContain('Honor');
  });

  it('asks for the skill of the named personnel in the panel', () => {
    const game = started(delphic, [real(HOSHI, 'h'), vulcan]);
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game, HOSHI)!.target });
    const { result } = panelOf(used);
    expect(result.current.triggerStep).toMatchObject({ step: 'chooseSkill', skills: ['Astrometrics', 'Honor'] });
  });

  it('is not offered at another mission, with no non-Human present, or when she is not in the attempt', () => {
    expect(offerOf(started(mission('m0'), [real(HOSHI, 'h'), vulcan]), HOSHI)).toBeUndefined();
    expect(offerOf(started(delphic, [real(HOSHI, 'h'), person('human')]), HOSHI)).toBeUndefined();
    expect(offerOf(started(delphic, [vulcan]), HOSHI)).toBeUndefined();
  });
});

describe('Kathryn Janeway Mostly Assimilated (#2949)', () => {
  // "When this personnel begins a mission attempt at a [DQ] mission, you may discard a card from hand to make her gain a
  // skill of your choice until the end of the mission attempt."
  const dq = mission('m0', { quadrant: 'd' });
  const hand = [card('e1', 'event')];

  it('discards a card from hand as its cost, then gains any skill of the player for the attempt', () => {
    const game = started(dq, [real(JANEWAY, 'j'), person('p1')], { hand });
    const offer = offerOf(game, JANEWAY)!;
    expect(offer.row.may).toBe(true);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target, ids: ['e1'] });
    expect(used.table.hand).toEqual([]);
    expect(used.table.discard.map((c) => c.id)).toContain('e1');
    const { result } = panelOf(used);
    expect(result.current.triggerStep).toMatchObject({ step: 'chooseSkill', skills: SKILLS });
    expect(dispatch(used, { type: 'effectStep', skill: 'Not a skill' })).toBe(used);
    const gained = dispatch(used, { type: 'effectStep', skill: 'Navigation' });
    expect(gained.table.attempt!.timed).toEqual([expect.objectContaining({ targetId: 'j', skills: ['Navigation'] })]);
    expect(skillsNowOf(gained.table, 'j')).toContain('Navigation');
    expect(gameLogText(gained.log)).toMatch(/made Kathryn Janeway.* gain Navigation/i);
    expect(skillsNowOf(ended(gained), 'j')).not.toContain('Navigation');
  });

  it('is not offered away from a [DQ] mission, nor while she has lost her next ability', () => {
    expect(offerOf(started(mission('m0'), [real(JANEWAY, 'j')], { hand }), JANEWAY)).toBeUndefined();
    // "While you command a [Bor] non-Dissident personnel, this personnel loses all of her skills and her next ability."
    expect(offerOf(started(dq, [real(JANEWAY, 'j'), person('b1', { affiliation: 'Borg' })], { hand }), JANEWAY)).toBeUndefined();
  });
});

describe('Arridor "Great Sage" (#2949)', () => {
  // "When you begin a mission attempt involving this personnel, you may reveal the top card of your deck. If it is a
  // personnel, make this personnel gain all of the revealed personnel's skills until the end of that mission attempt."
  const top = person('t1', { skills: 'Biology 2 Navigation' });

  it('reveals the top card of the deck, which stays there, and gains its printed skills for the attempt', () => {
    const game = started(mission('m0'), [real(ARRIDOR, 'a'), person('p1')], { drawDeck: [top, card('e2', 'event')] });
    const offer = offerOf(game, ARRIDOR)!;
    expect(offer.row.may).toBe(true);
    const used = dispatch(game, { type: 'useTrigger', target: offer.target });
    const done = dispatch(used, { type: 'effectStep' });
    expect(done.table.drawDeck.map((c) => c.id)).toEqual(['t1', 'e2']);
    expect(done.table.attempt!.timed).toEqual([
      expect.objectContaining({ targetId: 'a', skills: ['Biology', 'Navigation', 'Navigation'] }),
    ]);
    expect(skillsNowOf(done.table, 'a')).toEqual(expect.arrayContaining(['Navigation', 'Biology']));
    expect(skillsNowOf(ended(done), 'a')).not.toContain('Navigation');
  });

  it('gains nothing when the top card is no personnel', () => {
    const game = started(mission('m0'), [real(ARRIDOR, 'a')], { drawDeck: [card('e2', 'event'), top] });
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game, ARRIDOR)!.target });
    const done = dispatch(used, { type: 'effectStep' });
    expect(done).not.toBe(used);
    expect(done.table.attempt!.timed ?? []).toEqual([]);
  });

  it('is not offered when he is not in the attempt', () => {
    const game = initialGameState(
      soloTable([
        { mission: mission('m0'), awayTeam: [person('p1')] },
        { mission: mission('m1'), awayTeam: [real(ARRIDOR, 'a')] },
      ]),
    );
    expect(offerOf(dispatch(game, { type: 'startAttempt', missionIndex: 0, personnel: 1, subtract: 0 }), ARRIDOR)).toBeUndefined();
  });
});

describe("T'Les Syrrannite (#2949)", () => {
  // "When this personnel begins a mission attempt at a mission worth 40 or more points, you may choose a personnel
  // present. That personnel gains Dissident until the end of this turn."
  const forty = mission('m0', { points: '40' });
  const keywordsNow = (table: TableState, id: string): string[] => {
    const view = tableViewOf(table);
    const p = personnel(view, { unstopped: false }).find((c) => c.id === id);
    return p ? keywordsOf(view, p) : [];
  };

  it('makes the personnel present the use names gain Dissident until the end of the turn', () => {
    const game = started(forty, [real(TLES, 't'), person('p1'), person('p2')]);
    const offer = offerOf(game, TLES)!;
    expect(offer.row.may).toBe(true);
    const done = dispatch(game, { type: 'useTrigger', target: offer.target, subject: 'p2' });
    expect(done.table.turnTimed).toEqual([expect.objectContaining({ targetId: 'p2', sourceId: 't', keywords: ['dissident'] })]);
    expect(keywordsNow(done.table, 'p2')).toContain('dissident');
    expect(keywordsNow(done.table, 'p1')).not.toContain('dissident');
    expect(gameLogText(done.log)).toMatch(/made p2 gain Dissident/);
    // It outlasts the attempt.
    expect(keywordsNow(ended(done), 'p2')).toContain('dissident');
  });

  it('is not offered at a mission worth less than 40 points', () => {
    expect(offerOf(started(mission('m0', { points: '35' }), [real(TLES, 't'), person('p1')]), TLES)).toBeUndefined();
  });
});
