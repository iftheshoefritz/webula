// Issue #2463: the steps whose cards are in the hand arc resolve on the prompt for a card that opts in: a "when you
// play" discard (Leeta, Niala), an event's discard to draw (That's the Last Time) and the hand side of an exchange
// (Vidiian Organ Bank). The hook gives the prompt step, the picks and the offered cards; the prompt calls the step's own
// callbacks, so the record entries and the undo are those of the panel. The titles are real, the other cards invented.
jest.mock('@dnd-kit/core', () => ({
  ...jest.requireActual('@dnd-kit/core'),
  useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
  useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
}));
jest.mock('posthog-js', () => ({ capture: jest.fn() }));

import React from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import CardHand from '../../../app/decks/practice/CardHand';

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', gametext: '', cost: '1', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const deckCard = (id: string) => card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}` }, { face: 'down' });
const personnel = (id: string, name: string, affiliation = 'federation') =>
  card(id, {
    type: 'personnel',
    name: name.toLowerCase(),
    originalName: name,
    affiliation,
    cost: '3',
    integrity: '5',
    cunning: '5',
    strength: '5',
  });
const event = (id: string, name: string) => card(id, { type: 'event', name: name.toLowerCase(), originalName: name });
const TRICORDER = card('h1', { type: 'equipment', name: 'tricorder', originalName: 'Tricorder' });
const PHASER = card('h2', { type: 'equipment', name: 'phaser', originalName: 'Phaser' });
const MEDKIT = card('h3', { type: 'equipment', name: 'medkit', originalName: 'Medkit' });

function table({ hand, awayTeam = [] }: { hand: CardInstance[]; awayTeam?: CardInstance[] }): TableState {
  return {
    ...initialTableState,
    hand,
    drawDeck: Array.from({ length: 10 }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'p' }) : null,
      ships: [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
  };
}

const run = (state: GameState, action: GameAction) => gameReducer(state, withShuffleOrders(state.table, action, state.log));
const AWAY_TEAM = { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } as const;
const played = (t: TableState, id: string) => run(initialGameState(t), { type: 'move', id, to: AWAY_TEAM });
const resolving = (t: TableState, id: string) => run(initialGameState(t), { type: 'move', id, to: 'resolving' });
const lastText = (game: GameState) => logEntryText(game.log[game.log.length - 1]);

// The hook on `game`, with a dispatch that records the actions the prompt's confirm sends.
function stagesOf(game: GameState, pileCarouselOn = false) {
  const sent: GameAction[] = [];
  const setOpenHand = jest.fn();
  const hook = renderHook(
    ({ game: g }: { game: GameState }) =>
      useEffectStages({
        table: g.table,
        game: g,
        data: [],
        dispatch: (action: GameAction) => sent.push(action),
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand,
        pileCarouselOn,
      }),
    { initialProps: { game } },
  );
  return { ...hook, sent, setOpenHand };
}

describe('a "when you play" discard on the prompt (#2463)', () => {
  const LEETA = personnel('leeta', 'Leeta Rebel Supporter');
  const DAMAR = personnel('damar', 'Damar Martyred Outlaw');

  it("puts Leeta's discard on the prompt, opens the hand arc, and moves the one pick with another tap", () => {
    const before = initialGameState(table({ hand: [TRICORDER, PHASER, LEETA] }));
    const { result, setOpenHand, rerender } = stagesOf(before);
    expect(result.current.promptStep).toBeUndefined();
    // The play makes the subject: the hand arc opens on entering the step.
    rerender({ game: run(before, { type: 'move', id: 'leeta', to: AWAY_TEAM }) });
    expect(result.current.promptKind).toBe('played');
    expect(result.current.promptStep).toMatchObject({ step: 'discardFromHand', count: 1 });
    expect(setOpenHand).toHaveBeenCalledWith('hand');
    act(() => result.current.toggleHandPick('h1'));
    expect(result.current.handPicks).toEqual(['h1']);
    // A count of 1 holds one pick, which another tap moves.
    act(() => result.current.toggleHandPick('h2'));
    expect(result.current.handPicks).toEqual(['h2']);
    act(() => result.current.toggleHandPick('h2'));
    expect(result.current.handPicks).toEqual([]);
  });

  it('confirms with the same entry as the panel, and one undo returns both cards to the hand', () => {
    const start = played(table({ hand: [TRICORDER, PHASER, LEETA] }), 'leeta');
    const { result, sent } = stagesOf(start);
    act(() => result.current.toggleHandPick('h2'));
    const step = result.current.promptStep;
    if (step?.step !== 'discardFromHand') throw new Error('no discard step');
    step.onDiscard(result.current.handPicks);
    expect(sent).toEqual([{ type: 'effectStep', ids: ['h2'] }]);
    const done = run(start, sent[0]);
    const panel = run(start, { type: 'effectStep', ids: ['h2'] });
    expect(done.log).toEqual(panel.log);
    expect(lastText(done)).toBe('Played Leeta Rebel Supporter at Invented Planet (cost 3); discarded Phaser');
    const undone = gameReducer(done, { type: 'undo' });
    expect(undone.table.hand.map((c) => c.id)).toEqual(['h1', 'h2', 'leeta']);
  });

  it("takes Niala Intelligence Asset's two picks in tap order, and no third", () => {
    const NIALA = personnel('niala', 'Niala Intelligence Asset');
    const { result } = stagesOf(played(table({ hand: [TRICORDER, PHASER, MEDKIT, NIALA] }), 'niala'));
    expect(result.current.promptStep).toMatchObject({ step: 'discardFromHand', count: 2 });
    act(() => result.current.toggleHandPick('h3'));
    act(() => result.current.toggleHandPick('h1'));
    act(() => result.current.toggleHandPick('h2'));
    expect(result.current.handPicks).toEqual(['h3', 'h1']);
  });

  it('puts the discard of a card with no opt-in on the prompt too, with the same entry and one undo (#3160)', () => {
    const start = played(table({ hand: [TRICORDER, PHASER, DAMAR] }), 'damar');
    const { result, sent } = stagesOf(start);
    expect(result.current.promptKind).toBe('played');
    expect(result.current.promptStep).toMatchObject({ step: 'discardFromHand', count: 1 });
    act(() => result.current.toggleHandPick('h1'));
    const step = result.current.promptStep;
    if (step?.step !== 'discardFromHand') throw new Error('no discard step');
    step.onDiscard(result.current.handPicks);
    expect(sent).toEqual([{ type: 'effectStep', ids: ['h1'] }]);
    const done = run(start, sent[0]);
    expect(done.log).toEqual(run(start, { type: 'effectStep', ids: ['h1'] }).log);
    expect(gameReducer(done, { type: 'undo' }).table.hand.map((c) => c.id)).toEqual(['h1', 'h2', 'damar']);
  });
});

describe("That's the Last Time's discard to draw on the prompt (#2463)", () => {
  const LAST_TIME = event('ev', "That's the Last Time");

  it('takes one pick, and draws two with the same entry as the panel', () => {
    const start = resolving(table({ hand: [TRICORDER, PHASER, LAST_TIME] }), 'ev');
    const { result, sent } = stagesOf(start);
    expect(result.current.promptKind).toBe('resolving');
    expect(result.current.promptStep).toMatchObject({ step: 'discardDraw', draw: 2 });
    act(() => result.current.toggleHandPick('h1'));
    act(() => result.current.toggleHandPick('h2'));
    expect(result.current.handPicks).toEqual(['h2']);
    const step = result.current.promptStep;
    if (step?.step !== 'discardDraw') throw new Error('no discard-to-draw step');
    step.onDiscardDraw(result.current.handPicks[0]);
    const done = run(start, sent[0]);
    expect(done.log).toEqual(run(start, { type: 'effectStep', ids: ['h2'] }).log);
    expect(done.table.discard.map((c) => c.id)).toContain('h2');
    expect(gameReducer(done, { type: 'undo' }).table).toEqual(start.table);
  });

  it('keeps the panel with an empty hand, where the panel says so', () => {
    const { result } = stagesOf(resolving(table({ hand: [LAST_TIME] }), 'ev'));
    expect(result.current.promptStep).toBeUndefined();
    expect(result.current.resolvingStep).toMatchObject({ step: 'discardDraw' });
  });
});

describe("Vidiian Organ Bank's hand side on the prompt (#2463)", () => {
  const BANK = event('ev', 'Vidiian Organ Bank');
  const HAND_VID = personnel('hv', 'Invented Hand Vidiian', 'vidiian');
  const TABLE_VID = personnel('tv', 'Invented Table Vidiian', 'vidiian');

  it('offers only the [Vid] personnel of the hand, then, with the carousel off, hands the pick to the panel', () => {
    const start = resolving(table({ hand: [TRICORDER, HAND_VID, BANK], awayTeam: [TABLE_VID] }), 'ev');
    const { result, setOpenHand } = stagesOf(start);
    expect(result.current.promptStep).toMatchObject({ step: 'exchange' });
    expect(result.current.handOffered('h1')).toBe(false);
    act(() => result.current.toggleHandPick('h1'));
    expect(result.current.handPicks).toEqual([]);
    act(() => result.current.toggleHandPick('hv'));
    expect(result.current.handPicks).toEqual(['hv']);
    act(() => result.current.confirmExchangeHand('hv'));
    expect(setOpenHand).toHaveBeenLastCalledWith(null);
    expect(result.current.promptStep).toBeUndefined();
    expect(result.current.resolvingStep).toMatchObject({ step: 'exchange', handPick: 'hv' });
  });

  it('with the carousel on, keeps the table side in place, in the carousel, and its confirm is one entry and one undo (#2464)', () => {
    const start = resolving(table({ hand: [TRICORDER, HAND_VID, BANK], awayTeam: [TABLE_VID] }), 'ev');
    const { result, sent } = stagesOf(start, true);
    // The hand side is on the prompt in both settings.
    expect(result.current.promptStep).toMatchObject({ step: 'exchange' });
    expect(result.current.promptInCarousel).toBe(false);
    act(() => result.current.toggleHandPick('hv'));
    act(() => result.current.confirmExchangeHand('hv'));
    expect(result.current.promptKind).toBe('resolving');
    expect(result.current.promptStep).toMatchObject({ step: 'exchange', handPick: 'hv' });
    expect(result.current.promptInCarousel).toBe(true);
    // No hand arc for the table side, and its pick starts empty.
    expect(result.current.handPromptStep).toBeUndefined();
    expect(result.current.resolveChoice).toEqual([]);
    act(() => result.current.setResolveChoice(['tv']));
    expect(result.current.resolveChoice).toEqual(['tv']);
    const step = result.current.promptStep as Extract<typeof result.current.promptStep, { step: 'exchange' }>;
    step.onExchange('hv', 'tv');
    const done = sent.reduce(run, start);
    expect(done.table.hand.map((c) => c.id)).toContain('tv');
    expect(done.log.length).toBe(start.log.length + 1);
    expect(gameReducer(done, { type: 'undo' }).table).toEqual(start.table);
  });
});

describe("Second Edition's download in the carousel (#2464)", () => {
  const SECOND_EDITION = event('ev', 'Second Edition');
  const ANN = personnel('ann', 'Ann Invented');
  const BO = personnel('bo', 'Bo Invented');
  const withCopy = (t: TableState): TableState => ({
    ...t,
    drawDeck: [...t.drawDeck, { ...personnel('ann2', 'Ann Invented'), face: 'down' }],
  });

  it('chooses in the carousel with the setting on, a personnel with no copy unavailable, in one entry and one undo', () => {
    const start = resolving(withCopy(table({ hand: [SECOND_EDITION], awayTeam: [ANN, BO] })), 'ev');
    const { result, sent } = stagesOf(start, true);
    expect(result.current.promptKind).toBe('resolving');
    expect(result.current.promptInCarousel).toBe(true);
    expect(result.current.handPromptStep).toBeUndefined();
    const step = result.current.promptStep as Extract<typeof result.current.promptStep, { step: 'download' }>;
    expect(step.step).toBe('download');
    expect(step.available('ann')).toBe(true);
    expect(step.available('bo')).toBe(false);
    step.onDownload('ann');
    const done = sent.reduce(run, start);
    expect(done.table.hand.map((c) => c.id)).toContain('ann2');
    expect(done.log.length).toBe(start.log.length + 1);
    expect(gameReducer(done, { type: 'undo' }).table).toEqual(start.table);
  });

  it('keeps the panel with the setting off, and with no personnel available', () => {
    const off = stagesOf(resolving(withCopy(table({ hand: [SECOND_EDITION], awayTeam: [ANN] })), 'ev')).result;
    expect(off.current.promptStep).toBeUndefined();
    expect(off.current.resolvingStep).toMatchObject({ step: 'download' });
    const none = stagesOf(resolving(table({ hand: [SECOND_EDITION], awayTeam: [BO] }), 'ev'), true).result;
    expect(none.current.promptStep).toBeUndefined();
    expect(none.current.resolvingStep).toMatchObject({ step: 'download' });
  });
});

describe('the hand arc of a step that offers some cards (#2463)', () => {
  const instances: CardInstance[] = ['a', 'b', 'c'].map((id) => ({
    id,
    card: { name: `card ${id}`, originalName: `Card ${id}`, imagefile: id } as CardInstance['card'],
    face: 'up',
  }));

  it('dims a card the step does not offer, and its tap takes no pick', () => {
    const onToggle = jest.fn();
    render(
      <CardHand
        instances={instances}
        open
        onOpen={() => {}}
        onClose={() => {}}
        selectedIds={[]}
        onToggleSelect={() => {}}
        choice={{ ids: ['a'], onToggle, offers: (id) => id !== 'b', label: 'of the cards to discard' }}
      />,
    );
    const b = document.querySelector<HTMLElement>('[data-card-id="b"]')!;
    expect(b).toHaveAttribute('data-unoffered', 'true');
    expect(b).toHaveStyle({ opacity: '0.5' });
    fireEvent.click(b);
    expect(onToggle).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector<HTMLElement>('[data-card-id="c"]')!);
    expect(onToggle).toHaveBeenCalledWith('c');
    expect(screen.getByRole('button', { name: 'Card a, 1 of the cards to discard' })).toBeInTheDocument();
  });
});
