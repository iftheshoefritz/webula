// The Play drop target (#1729): during a drag of an event that resolves at once from the hand, a target
// above the bottom row plays it into the resolving zone. `?fixture=costs` ends its hand with These Are
// The Voyages (cost 1) and At What Cost? (cost 0), and holds Surprise Party, which plays in the core.
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

// The rows are read by hand, normalised as `parseCardData` does: Jest does not load the real d3.
const mockData: any[] = (() => {
  const { readFileSync } = jest.requireActual('fs');
  const { join } = jest.requireActual('path');
  const [head, ...rows] = (readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8') as string)
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: any = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.collectorsinfo = row.collectorsinfo.replace(/(^|[^0-9])0+(\d+)/g, '$1$2');
    row.originalName = r[head.indexOf('Name')];
    row.missiontype = row.type === 'mission' ? row.mission : '';
    return row;
  });
})();
jest.mock('../../../hooks/useDataFetching', () => ({
  __esModule: true,
  default: () => ({ data: mockData, loading: false }),
}));

jest.mock('next-auth/react', () => ({
  getSession: jest.fn().mockResolvedValue(null),
  signIn: jest.fn(),
}));

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

// Just enough of dnd-kit to drive the drag handlers directly: jsdom has no pointer geometry.
let mockOnDragStart: ((event: any) => void) | null = null;
let mockOnDragMove: ((event: any) => void) | null = null;
let mockOnDragEnd: ((event: any) => void) | null = null;
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual('@dnd-kit/core');
  return {
    ...actual,
    DndContext: ({ children, onDragStart, onDragMove, onDragEnd }: any) => {
      mockOnDragStart = onDragStart;
      mockOnDragMove = onDragMove;
      mockOnDragEnd = onDragEnd;
      return children;
    },
    DragOverlay: ({ children }: any) => <div data-testid="drag-overlay">{children}</div>,
    useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, transform: null, isDragging: false }),
    useDroppable: () => ({ setNodeRef: () => {}, isOver: false }),
  };
});

import React from 'react';
import { render, act, screen, within } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';
import { CHARGE_CHIP_MS } from '../../../app/decks/practice/TurnCounters';
import { PLAY_TARGET_MARGIN, playTargetEligible, playTargetLine } from '../../../app/decks/practice/playTargetRules';
import { CardInstance } from '../../../app/decks/practice/tableReducer';

const event = (gametext: string): CardInstance => ({ id: 'e', key: 'e', card: { type: 'event', gametext } as any, faceUp: true }) as any;
const resolving = event('Draw two cards.');

describe('playTargetEligible (#1729)', () => {
  const base = {
    resolveEvents: true,
    table: { segment: 'playAndDraw' as const, attempt: undefined, resolving: [] },
    group: [resolving],
    fromHand: true,
  };

  it('is true for one event that resolves at once, from the hand, in play and draw, with the setting on', () => {
    expect(playTargetEligible(base)).toBe(true);
  });

  // #2659: an interrupt whose order the table offers plays its order there, whatever the setting.
  it('is true for one interrupt with an available order, with the setting off, in the orders segment', () => {
    const interrupt = { ...resolving, card: { type: 'interrupt', gametext: 'Order - Draw a card.' } as any };
    const orders = { ...base, resolveEvents: false, table: { ...base.table, segment: 'orders' as const }, group: [interrupt] };
    expect(playTargetEligible({ ...orders, orderPlayable: true })).toBe(true);
    expect(playTargetEligible(orders)).toBe(false);
    expect(playTargetEligible({ ...orders, orderPlayable: true, group: [interrupt, interrupt] })).toBe(false);
  });

  it('is true for a core event with a "When you play this event" clause (#1796)', () => {
    expect(playTargetEligible({ ...base, group: [event('Plays in your core. When you play this event, name a skill.')] })).toBe(true);
  });

  it.each([
    ['the setting is off', { resolveEvents: false }],
    ['the segment is orders', { table: { ...base.table, segment: 'orders' as const } }],
    ['an attempt is in progress', { table: { ...base.table, attempt: {} as any } }],
    ['an event is resolving', { table: { ...base.table, resolving: [resolving] } }],
    ['the drag is not from the hand', { fromHand: false }],
    ['the drag carries two cards', { group: [resolving, resolving] }],
    ['the event plays in the core', { group: [event('Plays in your core.')] }],
    [
      'a core event with play text is not from the hand',
      { group: [event('Plays in your core. When you play this event, name a skill.')], fromHand: false, fromDiscard: true },
    ],
  ])('is false when %s', (_, change) => {
    expect(playTargetEligible({ ...base, ...change })).toBe(false);
  });
});

describe('playTargetLine (#1729)', () => {
  it('is the margin above the highest top', () => {
    expect(playTargetLine([500, 420])).toBe(420 - PLAY_TARGET_MARGIN);
    expect(playTargetLine([500, null])).toBe(500 - PLAY_TARGET_MARGIN);
    expect(playTargetLine([undefined, null])).toBeNull();
  });
});

const KEY = 'practiceGame:fixture=costs';
const saved = () => JSON.parse(localStorage.getItem(KEY)!);
const handIdOf = (name: string): string => saved().table.hand.find((c: any) => saved().dealtDeck[c.key].row.originalName === name).id;

// Every element sits at a top of 500 in this test, so the line is 500 less the margin.
const LINE = 500 - PLAY_TARGET_MARGIN;
const PRESS = { clientX: 300, clientY: 560 };

const startDrag = (id: string) =>
  act(() => {
    mockOnDragStart!({ active: { id, data: { current: {} } }, activatorEvent: PRESS });
  });
const moveTo = (id: string, y: number) =>
  act(() => {
    mockOnDragMove!({ active: { id }, delta: { x: 0, y: y - PRESS.clientY } });
  });
const dropOn = (id: string, overId: string, y: number) =>
  act(() => {
    mockOnDragEnd!({ active: { id }, over: { id: overId }, delta: { x: 0, y: y - PRESS.clientY } });
  });

describe('the Play target on ?fixture=costs (#1729)', () => {
  let rectSpy: jest.SpyInstance;

  const renderTable = async (resolveEvents: boolean, fixture = 'costs') => {
    localStorage.clear();
    // These tests check the grid panels of the crews, the away teams and the choices (#2061).
    localStorage.setItem(PILE_CAROUSEL_KEY, 'false');
    localStorage.setItem('practice-resolve-events', String(resolveEvents));
    mockSearchParamsValue = new URLSearchParams(`fixture=${fixture}&reset=1&menu=0`);
    await act(async () => {
      render(<PracticeDrawPage />);
    });
  };

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })),
    });
    rectSpy = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 500,
      bottom: 580,
      left: 0,
      right: 800,
      width: 800,
      height: 80,
      x: 0,
      y: 500,
      toJSON: () => ({}),
    } as DOMRect);
  });

  afterEach(() => rectSpy.mockRestore());

  it('offers the optional cost of a play in the charge chip, with no setting stored (#3095)', async () => {
    await renderTable(false);
    const id = handIdOf('Goran');
    startDrag(id);
    dropOn(id, 'mission-on-0', 300);
    expect(screen.getByTestId('charge-chip')).toBeInTheDocument();
    // Closed, the chip marks the choice; a tap shows it (#3139).
    expect(screen.getByTestId('charge-line-mark')).toBeInTheDocument();
    act(() => screen.getByTestId('charge-chip-line').click());
    expect(screen.getByTestId('charge-choice')).toBeInTheDocument();
  });

  it('shows above the line only, and a drop on it plays These Are The Voyages into the resolve prompt (#1870)', async () => {
    await renderTable(true);
    const id = handIdOf('These Are The Voyages');
    startDrag(id);
    moveTo(id, LINE + 4);
    expect(screen.queryByTestId('play-target')).toBeNull();
    moveTo(id, LINE - 4);
    const target = screen.getByTestId('play-target');
    expect(target).toHaveAttribute('data-zone', 'resolving');
    expect(target).toHaveTextContent('Play');
    moveTo(id, LINE + 4);
    expect(screen.queryByTestId('play-target')).toBeNull();
    moveTo(id, 100);
    dropOn(id, 'resolving', 100);
    expect(screen.queryByTestId('play-target')).toBeNull();
    expect(saved().table.resolving[0].id).toBe(id);
    // These Are The Voyages resolves in the prompt, with no panel (#1870).
    expect(screen.getByTestId('resolve-prompt')).toBeInTheDocument();
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
    expect(screen.getByTestId('turn-counters')).toHaveTextContent('1/7');
    expect(screen.getByTestId('undo-button')).toHaveAttribute('aria-label', 'Undo: Played These Are The Voyages (cost 1)');
  });

  it('plays At What Cost? into the resolving panel, whose Resolved → Discard one undo takes back (#1728)', async () => {
    await renderTable(true);
    const id = handIdOf('At What Cost?');
    startDrag(id);
    moveTo(id, 100);
    dropOn(id, 'resolving', 100);
    expect(saved().table.resolving[0].id).toBe(id);
    expect(screen.queryByTestId('resolve-prompt')).toBeNull();
    expect(screen.getByTestId('resolving-panel')).toBeInTheDocument();
    expect(screen.getByTestId('resolving-discard')).toHaveTextContent('Resolved → Discard');
    expect(screen.getByTestId('resolving-cancel')).toBeInTheDocument();
    const card = screen.getByTestId('resolving-card');
    expect(card).toHaveAttribute('data-zone', 'resolving');
    expect(card.querySelector('[data-card-id]')).toHaveAttribute('data-card-id', id);
    act(() => screen.getByTestId('resolving-discard').click());
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
    expect(saved().table.resolving).toEqual([]);
    expect(saved().table.discard.map((c: any) => c.id)).toEqual([id]);
    act(() => screen.getByTestId('undo-button').click());
    expect(screen.getByTestId('resolving-panel')).toBeInTheDocument();
    expect(saved().table.resolving[0].id).toBe(id);
  });

  it('shows the charge as a row inside the resolving panel, with no floating chip, and its buttons correct it (#3106)', async () => {
    await renderTable(true);
    const id = handIdOf('At What Cost?');
    startDrag(id);
    moveTo(id, 100);
    dropOn(id, 'resolving', 100);
    const panel = screen.getByTestId('resolving-panel');
    const row = within(panel).getByTestId('resolving-charge');
    expect(row).toHaveAttribute('role', 'status');
    expect(screen.queryByTestId('charge-chip')).toBeNull();
    const before = screen.getByTestId('turn-counters').textContent;
    act(() => within(row).getByTestId('charge-plus').click());
    expect(screen.getByTestId('turn-counters').textContent).not.toBe(before);
    act(() => within(row).getByTestId('charge-minus').click());
    expect(screen.getByTestId('turn-counters').textContent).toBe(before);
    // With the panel closed, the charge shows in the floating chip again.
    act(() => screen.getByTestId('resolving-discard').click());
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
    expect(screen.queryByTestId('resolving-charge')).toBeNull();
    expect(screen.getByTestId('charge-chip')).toBeInTheDocument();
  });

  // #3110: only the floating chip is timed. Fake timers start after the table has rendered.
  describe('the time of the charge (#3110)', () => {
    afterEach(() => jest.useRealTimers());

    const playAtWhatCost = async (resolveEvents = true) => {
      await renderTable(resolveEvents);
      jest.useFakeTimers();
      const id = handIdOf('At What Cost?');
      startDrag(id);
      moveTo(id, 100);
      dropOn(id, resolveEvents ? 'resolving' : 'core', 100);
    };
    const wait = (ms: number) =>
      act(() => {
        jest.advanceTimersByTime(ms);
      });
    const expectChipForItsTime = () => {
      wait(CHARGE_CHIP_MS - 100);
      expect(screen.getByTestId('charge-chip')).toBeInTheDocument();
      wait(200);
      expect(screen.queryByTestId('charge-chip')).toBeNull();
    };

    it('keeps the row in the open panel, and shows the chip for its full time once the panel closes', async () => {
      await playAtWhatCost();
      wait(2 * CHARGE_CHIP_MS);
      const row = within(screen.getByTestId('resolving-panel')).getByTestId('resolving-charge');
      const before = screen.getByTestId('turn-counters').textContent;
      act(() => within(row).getByTestId('charge-plus').click());
      expect(screen.getByTestId('turn-counters').textContent).not.toBe(before);
      wait(2 * CHARGE_CHIP_MS);
      act(() => screen.getByTestId('resolving-discard').click());
      expectChipForItsTime();
    });

    it('shows the row again when the panel opens from the small card after the chip timed out', async () => {
      await playAtWhatCost();
      wait(2 * CHARGE_CHIP_MS);
      act(() => screen.getByTestId('resolving-view-table').click());
      expectChipForItsTime();
      act(() => screen.getByTestId('resolving-mini').querySelector('button')!.click());
      expect(within(screen.getByTestId('resolving-panel')).getByTestId('resolving-charge')).toBeInTheDocument();
      expect(screen.queryByTestId('charge-chip')).toBeNull();
    });

    it('removes the row with an undo', async () => {
      await playAtWhatCost();
      wait(2 * CHARGE_CHIP_MS);
      act(() => screen.getByTestId('undo-button').click());
      expect(screen.queryByTestId('resolving-charge')).toBeNull();
      expect(screen.queryByTestId('charge-chip')).toBeNull();
    });

    it('times the chip as before with no panel', async () => {
      await playAtWhatCost(false);
      expectChipForItsTime();
    });
  });

  it('collapses the panel to the small card with the eye button and with Escape, and a tap on it brings it back (#1728)', async () => {
    await renderTable(true);
    const id = handIdOf('At What Cost?');
    startDrag(id);
    moveTo(id, 100);
    dropOn(id, 'resolving', 100);
    act(() => screen.getByTestId('resolving-view-table').click());
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
    const mini = screen.getByTestId('resolving-mini');
    expect(mini).toHaveAttribute('data-zone', 'resolving');
    act(() => mini.querySelector('button')!.click());
    expect(screen.getByTestId('resolving-panel')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
    expect(screen.getByTestId('resolving-mini')).toBeInTheDocument();
    expect(saved().table.resolving[0].id).toBe(id);
  });

  it('leaves a drop on the discard pile uncharged', async () => {
    await renderTable(true);
    const id = handIdOf('These Are The Voyages');
    startDrag(id);
    moveTo(id, LINE + 40);
    expect(screen.queryByTestId('play-target')).toBeNull();
    dropOn(id, 'discard', LINE + 40);
    expect(saved().table.discard.map((c: any) => c.id)).toEqual([id]);
    expect(saved().table.resolving).toEqual([]);
    expect(screen.getByTestId('turn-counters')).toHaveTextContent('0/7');
  });

  // The drag hides the discard search, and it came back over the resolving panel (#1918).
  it('a Recall play closes the discard search it came from, so the resolve is on top (#1918)', async () => {
    await renderTable(true, 'recall');
    const save = () => JSON.parse(localStorage.getItem('practiceGame:fixture=recall')!);
    const id = save().table.discard.find((c: any) => save().dealtDeck[c.key].row.originalName === 'Miracle Working').id;
    act(() => screen.getByAltText('Discard pile').parentElement!.click());
    expect(screen.getByTestId('pile-carousel')).toBeInTheDocument();
    startDrag(id);
    moveTo(id, 100);
    dropOn(id, 'resolving', 100);
    expect(save().table.resolving[0].id).toBe(id);
    // The pile still holds cards, so any other drag out of the search keeps it open (#675).
    expect(save().table.discard.length).toBeGreaterThan(0);
    // Miracle Working resolves on the prompt (#2463).
    expect(screen.getByTestId('resolve-prompt')).toBeInTheDocument();
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.queryByTestId('card-list-panel-discard')).toBeNull();
  });

  it('any other drag out of the discard search keeps it open while the pile holds cards (#675)', async () => {
    await renderTable(true, 'recall');
    const id = JSON.parse(localStorage.getItem('practiceGame:fixture=recall')!).table.discard[0].id;
    act(() => screen.getByAltText('Discard pile').parentElement!.click());
    startDrag(id);
    dropOn(id, 'hand', LINE + 40);
    expect(JSON.parse(localStorage.getItem('practiceGame:fixture=recall')!).table.hand.map((c: any) => c.id)).toContain(id);
    expect(screen.getByTestId('pile-carousel')).toBeInTheDocument();
  });

  it('never shows for Surprise Party, which plays in the core', async () => {
    await renderTable(true);
    const id = handIdOf('Surprise Party');
    startDrag(id);
    moveTo(id, 100);
    expect(screen.queryByTestId('play-target')).toBeNull();
    dropOn(id, 'resolving', 100);
    expect(saved().table.resolving).toEqual([]);
  });

  it('never shows with the setting off', async () => {
    await renderTable(false);
    const id = handIdOf('These Are The Voyages');
    startDrag(id);
    moveTo(id, 100);
    expect(screen.queryByTestId('play-target')).toBeNull();
  });
});

describe('a core event with play text on ?fixture=costs (#1796)', () => {
  let rectSpy: jest.SpyInstance;

  const renderTable = async (resolveEvents: boolean, query = 'fixture=costs&reset=1&menu=0') => {
    if (query.includes('reset=1')) localStorage.clear();
    localStorage.setItem('practice-resolve-events', String(resolveEvents));
    mockSearchParamsValue = new URLSearchParams(query);
    await act(async () => {
      render(<PracticeDrawPage />);
    });
  };

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })),
    });
    rectSpy = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 500,
      bottom: 580,
      left: 0,
      right: 800,
      width: 800,
      height: 80,
      x: 0,
      y: 500,
      toJSON: () => ({}),
    } as DOMRect);
  });

  afterEach(() => rectSpy.mockRestore());

  it('plays Peak Performance from the Play target into the panel, and Resolved → Core puts it in the core', async () => {
    await renderTable(true);
    const id = handIdOf('Peak Performance');
    startDrag(id);
    moveTo(id, 100);
    expect(screen.getByTestId('play-target')).toBeInTheDocument();
    dropOn(id, 'resolving', 100);
    expect(saved().table.resolving[0].id).toBe(id);
    expect(screen.getByTestId('turn-counters')).toHaveTextContent('1/7');
    expect(screen.queryByTestId('resolving-discard')).toBeNull();
    act(() => screen.getByTestId('resolving-core').click());
    expect(saved().table.resolving).toEqual([]);
    expect(saved().table.core.map((c: any) => c.id)).toContain(id);
    expect(screen.queryByTestId('resolving-panel')).toBeNull();
    expect(screen.getByTestId('undo-button')).toHaveAttribute('aria-label', 'Undo: Resolved Peak Performance, and it went to the core');
    act(() => screen.getByTestId('undo-button').click());
    expect(saved().table.resolving[0].id).toBe(id);
    expect(screen.getByTestId('resolving-panel')).toBeInTheDocument();
  });

  it('opens the panel on a drop on the core too, and a reload keeps it', async () => {
    await renderTable(true);
    const id = handIdOf('Peak Performance');
    startDrag(id);
    moveTo(id, LINE + 40);
    dropOn(id, 'core', LINE + 40);
    expect(saved().table.resolving[0].id).toBe(id);
    expect(screen.getByTestId('resolving-core')).toBeInTheDocument();
    expect(screen.getByTestId('undo-button')).toHaveAttribute('aria-label', 'Undo: Played Peak Performance (cost 1)');
    document.body.innerHTML = '';
    await renderTable(true, 'fixture=costs&menu=0');
    expect(screen.getByTestId('resolving-panel')).toBeInTheDocument();
    expect(screen.getByTestId('resolving-core')).toBeInTheDocument();
  });

  it('plays straight into the core with the setting off', async () => {
    await renderTable(false);
    const id = handIdOf('Peak Performance');
    startDrag(id);
    moveTo(id, LINE + 40);
    dropOn(id, 'core', LINE + 40);
    expect(saved().table.resolving).toEqual([]);
    expect(saved().table.core.map((c: any) => c.id)).toContain(id);
  });

  it('keeps Surprise Party, which has no play text, a plain play into the core', async () => {
    await renderTable(true);
    const id = handIdOf('Surprise Party');
    startDrag(id);
    moveTo(id, LINE + 40);
    dropOn(id, 'core', LINE + 40);
    expect(saved().table.resolving).toEqual([]);
    expect(saved().table.core.map((c: any) => c.id)).toContain(id);
  });
});
