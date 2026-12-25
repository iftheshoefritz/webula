// Issue #3018 (part of #2820, batch 13 of #2758): two "While this personnel is attempting a mission, you may …" actions of
// a personnel, on the table of `?fixture=bot-select-again`, at Moab IV (slot 0). The other personnel are invented.
//
// Tasha Yar Tactical Officer (5P029): "… you may place her on top of her owner's deck to prevent one of your personnel
// present from being stopped by dilemmas until the end of this turn."
//
// Rudolph Ransom Devious Captain (20V029): "… you may lose 5 points and choose two of your stopped [Voy] Treachery
// personnel present and stop this personnel to unstop those two personnel. Those personnel join this mission attempt."
import { act, renderHook } from '@testing-library/react';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { isRecordEntry } from '../../../app/decks/practice/game/record/entries';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TASHA = 'Tasha Yar Tactical Officer';
const RANSOM = 'Rudolph Ransom Devious Captain';

const rowOf = (name: string) => cardData.find((r) => r.originalName === name)!;
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

const one = (id: string, over: { icons?: string; skills?: string; stopped?: boolean; strength?: string } = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'Federation',
    species: 'Human',
    cost: '2',
    icons: over.icons ?? '',
    skills: over.skills ?? '',
    integrity: '5',
    cunning: '6',
    strength: over.strength ?? '5',
  } as CardInstance['card'],
  face: 'up',
  ...(over.stopped ? { stopped: true } : {}),
});
const real = (id: string, name: string, stopped = false): CardInstance => ({
  id,
  card: rowOf(name),
  face: 'up',
  ...(stopped ? { stopped } : {}),
});
const equinox = (id: string, stopped = true, skills = 'treachery geology') => one(id, { icons: '[voy]', skills, stopped });

// The group `team` faces `dilemma` at Moab IV, its reveal snapshot as the table stood at the reveal.
function deal(team: CardInstance[], { dilemma = 'No Kill I', score = 10 } = {}): GameState {
  const { table } = dealRevealFixtureWithDeck('bot-select-again', true);
  const attempt = table.attempt!;
  const { picks: _picks, ...snapshot } = attempt.revealSnapshot!;
  return initialGameState({
    ...table,
    score,
    dilemmaStack: [{ ...table.dilemmaStack[0], card: rowOf(dilemma) }],
    missions: table.missions.map((m, i) => (i === 0 ? { ...m, awayTeam: team } : m)),
    attempt: {
      ...attempt,
      revealSnapshot: { ...snapshot, personnel: team.map((c) => ({ id: c.id, stopped: !!c.stopped })) },
    },
  });
}
const offersOf = (s: GameState, id: string) => attemptAbilitiesOf(s).filter((o) => o.id === id);
const awayTeam = (s: GameState) => s.table.missions[0].awayTeam;
// The dilemma resolved, press by press.
function resolved(s: GameState): GameState {
  let r = s;
  for (let i = 0; i < 8 && !r.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(r); i++) r = run(r, botResolveStepOf(r)!.press);
  return r;
}
const facing = (s: GameState) => Object.fromEntries(s.table.attempt!.revealSnapshot!.personnel.map((p) => [p.id, p.stopped]));

describe.each([TASHA, RANSOM])('%s (#3018)', (title) => {
  it('is a valid row that quotes the card data', () => {
    const [row, ...rest] = ATTEMPT_ABILITIES.filter((a) => a.title === title);
    expect(rest).toEqual([]);
    expect(rowOf(title).gametext).toBe(row.text.toLowerCase());
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('Tasha Yar Tactical Officer (#3018)', () => {
  const team = () => [real('tasha', TASHA), one('data'), one('stopped', { stopped: true })];
  const use = (s: GameState, picked = 'data') =>
    run(s, { type: 'useAttemptAbility', id: 'tasha', index: offersOf(s, 'tasha')[0].ability.index, targetId: 'tasha', ids: [picked] });

  it('is one offer, to an unstopped Tasha with another unstopped personnel present, whom alone she may name', () => {
    expect(offersOf(deal(team()), 'tasha').map((o) => o.targetId)).toEqual(['tasha']);
    expect(offersOf(deal([real('tasha', TASHA, true), one('data')]), 'tasha')).toEqual([]);
    expect(offersOf(deal([real('tasha', TASHA), one('stopped', { stopped: true })]), 'tasha')).toEqual([]);
    const s = deal(team());
    expect(use(s, 'tasha')).toBe(s);
    expect(use(s, 'stopped')).toBe(s);
  });

  it('places her on top of the draw deck and keeps the chosen personnel from the stop of the dilemma', () => {
    const s = deal(team(), { dilemma: 'No Kill I' });
    const alone = deal([one('data')], { dilemma: 'No Kill I' });
    const stoppedIn = (g: GameState) => awayTeam(g).flatMap((c) => (c.stopped ? [c.id] : []));
    expect(stoppedIn(resolved(alone))).toEqual(['data']);
    const used = use(s);
    expect(used.table.drawDeck[0].id).toBe('tasha');
    expect(awayTeam(used).map((c) => c.id)).toEqual(['data', 'stopped']);
    expect(facing(used)).toEqual({ data: false, stopped: true });
    expect(stoppedIn(resolved(used))).toEqual(['stopped']);
    expect(logEntryText(used.log.at(-1)!)).toContain('prevented Invented data from being stopped by dilemmas until the end of this turn');
    expect(isRecordEntry(JSON.parse(JSON.stringify(used.log.at(-1))))).toBe(true);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it('protects the personnel past the attempt, to the end of the turn', () => {
    const used = use(deal(team()));
    expect(used.table.turnTimed).toEqual([expect.objectContaining({ targetId: 'data', cannotBeStoppedByDilemmas: true })]);
    expect(used.table.attempt!.timed ?? []).toEqual([]);
  });
});

describe('Rudolph Ransom Devious Captain (#3018)', () => {
  const team = () => [real('ransom', RANSOM), equinox('lessing'), equinox('burke'), equinox('gilmore'), one('data', { stopped: true })];
  const use = (s: GameState, ids: string[]) =>
    run(s, { type: 'useAttemptAbility', id: 'ransom', index: offersOf(s, 'ransom')[0].ability.index, targetId: 'ransom', ids });

  it('is offered with two stopped [Voy] Treachery personnel present and a point to lose', () => {
    expect(offersOf(deal(team()), 'ransom')).toHaveLength(1);
    expect(offersOf(deal(team(), { score: 0 }), 'ransom')).toEqual([]);
    expect(offersOf(deal([real('ransom', RANSOM), equinox('lessing'), equinox('burke', false)]), 'ransom')).toEqual([]);
    expect(offersOf(deal([real('ransom', RANSOM), equinox('lessing'), one('data', { stopped: true })]), 'ransom')).toEqual([]);
    expect(offersOf(deal([real('ransom', RANSOM, true), equinox('lessing'), equinox('burke')]), 'ransom')).toEqual([]);
  });

  it('loses 5 points, stops him and unstops the two, who face the dilemma in his place', () => {
    const s = deal(team());
    const used = use(s, ['lessing', 'gilmore']);
    expect(used.table.score).toBe(5);
    expect(Object.fromEntries(awayTeam(used).map((c) => [c.id, !!c.stopped]))).toEqual({
      ransom: true,
      lessing: false,
      burke: true,
      gilmore: false,
      data: true,
    });
    expect(facing(used)).toEqual({ ransom: true, lessing: false, burke: true, gilmore: false, data: true });
    // "Unless you have 2 Geology": the two have it, so no one of them is stopped.
    const active = (g: GameState) => awayTeam(g).flatMap((c) => (c.stopped ? [] : [c.id]));
    const holiday = use(deal(team(), { dilemma: "Captain's Holiday" }), ['lessing', 'gilmore']);
    expect(active(resolved(holiday))).toEqual(['lessing', 'gilmore']);
    // "Unless you have … 3 Treachery": the two have 2, and Ransom, whom the cost stopped, adds none.
    const liaisons = use(deal(team(), { dilemma: 'Dangerous Liaisons' }), ['lessing', 'gilmore']);
    expect(active(resolved(liaisons))).toEqual([]);
    const text = logEntryText(used.log.at(-1)!);
    expect(text).toContain('lost 5 points');
    expect(text).toContain('unstopped Invented lessing and Invented gilmore');
    expect(isRecordEntry(JSON.parse(JSON.stringify(used.log.at(-1))))).toBe(true);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it('refuses a pick of one, of the same one twice, or of a personnel that does not qualify', () => {
    const s = deal(team());
    for (const ids of [['lessing'], ['lessing', 'lessing'], ['lessing', 'data'], ['lessing', 'ransom']]) expect(use(s, ids)).toBe(s);
  });

  it('opens the pick of two from the strip, with the words of the card', () => {
    const s = deal(team());
    const dispatched: GameAction[] = [];
    const { result } = renderHook(() =>
      useEffectOffers({ table: s.table, game: s, dispatch: (a: GameAction) => void dispatched.push(a) } as never),
    );
    act(() => result.current.takeStripAbility(result.current.abilityOffers.find((o) => o.id === 'ransom')!));
    expect(result.current.abilityCostStep).toMatchObject({ task: 'Choose two of your stopped [Voy] Treachery personnel present' });
    expect(dispatched).toEqual([]);
  });
});
