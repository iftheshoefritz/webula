// Issue #3191: Inferiority, "Place this dilemma in your core. When your personnel begin a mission attempt, your opponent
// may remove this dilemma from the game to draw three extra dilemmas and spend three extra in total cost on dilemmas."
// In a bot game the bot uses a copy in the player's core at the start of an attempt when its dilemma pile holds more
// cards than the draw so far. The dilemma is the bot registry's; every other card is invented.
import { fireEvent, render, screen } from '@testing-library/react';
import { attemptBeginsOf } from '../../../lib/dilemmaBot/pile/attemptBegins';
import { AttemptDialog } from '../../../app/decks/practice/AttemptPanel';
import { attemptMissionRulesOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import {
  initialTableState,
  MISSION_SLOTS,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, gametext: '', cost: '1', type, name: id, originalName: id, ...extra } as CardInstance['card'],
  face: 'up',
});
const inferiority = (id: string): CardInstance => card(id, 'dilemma', { name: 'inferiority', originalName: 'Inferiority', cost: '3' });
const person = (id: string): CardInstance => card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Physics' });
const pileOf = (n: number): CardInstance[] =>
  Array.from({ length: n }, (_, i) => ({
    ...card(`d${i}`, 'dilemma', { name: 'invented', originalName: 'Invented' }),
    face: 'down' as const,
  }));

function table(opts: { core?: CardInstance[]; pile?: number; bot?: boolean } = {}): TableState {
  return {
    ...initialTableState,
    ...(opts.bot === false ? {} : { opponent: 'bot' as const }),
    core: opts.core ?? [inferiority('i1')],
    dilemmaPile: pileOf(opts.pile ?? 10),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', 'mission', { missiontype: 'p', points: '30', skills: 'Physics' }) : null,
      ships: [],
      awayTeam: i === 0 ? [person('p0'), person('p1'), person('p2')] : [],
      underMission: [],
    })),
  };
}

const named = (ids: string[]) => ids.map((id) => ({ id, name: 'Inferiority' }));

describe('the attempt.begins hooks of the core (#3191)', () => {
  it('uses one copy when the pile holds more cards than the draw', () => {
    expect(attemptBeginsOf(named(['i1']), 3, 3, 4)).toEqual({
      draw: 3,
      spend: 3,
      removed: ['i1'],
      changes: [{ source: 'Inferiority', draw: 3, spend: 3 }],
    });
  });

  it('keeps the copy when the pile holds the draw or fewer', () => {
    expect(attemptBeginsOf(named(['i1']), 3, 3, 3)).toEqual({ draw: 0, spend: 0, removed: [], changes: [] });
  });

  it('uses two copies at once with a pile larger than N + 3', () => {
    expect(attemptBeginsOf(named(['i1', 'i2']), 3, 3, 7)).toMatchObject({
      draw: 6,
      spend: 6,
      removed: ['i1', 'i2'],
      changes: [{ source: 'Inferiority', draw: 6, spend: 6 }],
    });
  });

  it('uses one of two copies with a pile between N and N + 3, and keeps the other', () => {
    expect(attemptBeginsOf(named(['i1', 'i2']), 3, 3, 6)).toMatchObject({ draw: 3, spend: 3, removed: ['i1'] });
  });

  it('does nothing with no copy, or a dilemma with no hook', () => {
    expect(attemptBeginsOf([], 3, 3, 10).removed).toEqual([]);
    expect(attemptBeginsOf([{ id: 'x', name: 'Invented' }], 3, 3, 10).removed).toEqual([]);
  });
});

describe('the popup (#3191)', () => {
  const panel = { kind: 'awayTeam' as const, missionIndex: 0 };

  it('shows the change and the raised Draw and Spend, and Start removes the copy', () => {
    const onStart = jest.fn();
    const rules = attemptMissionRulesOf(table(), panel);
    render(<AttemptDialog mission="M" personnel={3} subtract={0} rules={rules} bot onStart={onStart} onCancel={() => {}} />);
    expect(screen.getByTestId('attempt-mission-change')).toHaveTextContent('Inferiority: draw +3, spend +3');
    expect(screen.getByTestId('attempt-bot-draw')).toHaveValue('6');
    expect(screen.getByTestId('attempt-bot-spend')).toHaveValue('6');
    fireEvent.click(screen.getByTestId('attempt-start'));
    expect(onStart).toHaveBeenCalledWith(
      3,
      0,
      { botDraw: 6, botSpend: 6 },
      { changes: ['Inferiority: draw +3, spend +3'], removedDilemmas: ['i1'] },
    );
  });

  it('drops the change when the player raises N to the pile size', () => {
    const rules = attemptMissionRulesOf(table({ pile: 5 }), panel);
    render(<AttemptDialog mission="M" personnel={3} subtract={0} rules={rules} bot onStart={() => {}} onCancel={() => {}} />);
    expect(screen.getByTestId('attempt-mission-change')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('attempt-personnel'), { target: { value: '5' } });
    expect(screen.queryByTestId('attempt-mission-change')).toBeNull();
    expect(screen.getByTestId('attempt-bot-draw')).toHaveValue('5');
  });

  it('reads no core dilemma in a game without the bot', () => {
    expect(attemptMissionRulesOf(table({ bot: false }), panel).botCore).toBeUndefined();
  });
});

describe('the start (#3191)', () => {
  const start = (extra: object = {}) => ({
    type: 'startAttempt' as const,
    missionIndex: 0,
    personnel: 3,
    subtract: 0,
    botDraw: 6,
    botSpend: 6,
    changes: ['Inferiority: draw +3, spend +3'],
    removedDilemmas: ['i1'],
    ...extra,
  });

  it('removes the copy from the game with the raised numbers, names it in the log, and one undo takes it all back', () => {
    const before = initialGameState(table());
    const started = gameReducer(before, start());
    expect(started.table.core).toEqual([]);
    expect(started.table.discard).toEqual([expect.objectContaining({ id: 'i1', removedFromGame: true })]);
    expect(started.table.attempt).toMatchObject({ draw: 6, spend: 6 });
    expect(started.log).toHaveLength(1);
    expect(logEntryText(started.log[0])).toContain('Inferiority: draw +3, spend +3; removed Inferiority from the game');
    const undone = gameReducer(started, { type: 'undo' });
    expect(undone.table.attempt).toBeUndefined();
    expect(undone.table.core.map((c) => c.id)).toEqual(['i1']);
    expect(undone.table.discard).toEqual([]);
  });

  it('removes it through a split Start and a botAttempt too', () => {
    const split = tableReducer(table(), { ...start(), botSplit: true });
    expect(split.discard.map((c) => c.id)).toEqual(['i1']);
    const t = table();
    const bot = tableReducer(t, {
      ...start(),
      type: 'botAttempt',
      pile: t.dilemmaPile.slice(6),
      drawn: t.dilemmaPile.slice(0, 6).map((c) => c.id),
      stack: [],
      random: false,
    });
    expect(bot.core).toEqual([]);
    expect(bot.discard).toEqual([expect.objectContaining({ id: 'i1', removedFromGame: true })]);
    expect(bot.attempt).toMatchObject({ draw: 6, spend: 6 });
  });

  it('refuses an id that is no dilemma of the core', () => {
    const t = table({ core: [inferiority('i1'), person('c1')] });
    expect(tableReducer(t, start({ removedDilemmas: ['c1'] }))).toBe(t);
    expect(tableReducer(t, start({ removedDilemmas: ['nope'] }))).toBe(t);
  });

  it('ignores the field in a game without the bot', () => {
    const t = tableReducer(table({ bot: false }), start());
    expect(t.core.map((c) => c.id)).toEqual(['i1']);
    expect(t.attempt).toBeDefined();
  });

  it('never acts in the attempt in which the copy was placed: the start read the core before it', () => {
    // The popup opens only with no attempt in progress, so a copy placed during the attempt is read at the next start.
    const t = tableReducer(table({ core: [] }), start({ removedDilemmas: undefined }));
    const placed = { ...t, core: [inferiority('i1')] };
    expect(placed.attempt).toMatchObject({ draw: 6 });
    expect(tableReducer(placed, start())).toBe(placed);
  });

  it('keeps the entry through a save and a load, and an entry from before still reads', () => {
    const started = gameReducer(initialGameState(table()), start());
    // The table of the save holds the deck's cards only; the log is what this checks.
    const deck = { mission: { count: 1, row: { collectorsinfo: '1M1', name: 'Mission', type: 'mission', missiontype: 'p' } } } as any;
    const save = toSavedGame(initialTableState, deck, 'builder', undefined, undefined, started.log);
    const loaded = fromSavedGame(JSON.stringify(save), deck);
    expect(loaded?.log.map(logEntryText)).toEqual(started.log.map(logEntryText));
    const { removed: _removed, ...old } = started.log[0] as (typeof started.log)[0] & { removed?: string[] };
    expect(logEntryText(old)).not.toContain('removed');
  });
});
