// `?fixture=turnstart` (#2162): a plain new game in deck order, with Forge Settlement, Boreth, Qo'noS and Kreetassa among its
// missions, for the start-of-turn chips. The test checks the deal the comments beside the fixture describe.
let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

// The rows are read by hand, normalised as `parseCardData` does: Jest does not load the real d3.
// One stable array: a fresh `data` each render would rerun the page's deck load forever.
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

import React from 'react';
import { render, act, fireEvent, screen } from '@testing-library/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';

const KEY = 'practiceGame:fixture=turnstart';

describe('?fixture=turnstart (#2162)', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      })),
    });
  });

  const deal = async () => {
    mockSearchParamsValue = new URLSearchParams('fixture=turnstart&reset=1&menu=0');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
  };
  const saved = () => {
    const game = JSON.parse(localStorage.getItem(KEY)!);
    const nameOf = (c: { key: string }) => game.dealtDeck[c.key].row.originalName as string;
    return { table: game.table, nameOf };
  };
  // The open offers show no name (#3258): their Use buttons name the card for a screen reader.
  const chipNames = () =>
    screen.queryAllByTestId('trigger-offer-use').map((n) => (n.getAttribute('aria-label') ?? '').replace(/^Use /, ''));

  it('deals the missions, a deck in a fixed order and no hand', async () => {
    await deal();
    const { table, nameOf } = saved();
    expect(table.missions.map((m: { mission: { key: string } }) => nameOf(m.mission))).toEqual([
      'Ceti Alpha V Forge Settlement',
      'Boreth Place of Questions',
      "Qo'noS Heart of the Empire",
      'Ferenginar Financial Hub',
      'Kreetassa Perform Intricate Ritual',
    ]);
    expect(table.hand).toEqual([]);
    expect(table.drawDeck.slice(0, 7).map(nameOf)).toEqual([
      'Levin',
      'Tricorder',
      'Christening *VP',
      'Christening *VP',
      'Christening *VP',
      'Energize *VP',
      'Energize *VP',
    ]);
    expect(table.drawDeck.slice(-5).map(nameOf)).toEqual([
      'Alvera Tree Ritual',
      'Klingon Tea Ceremony',
      'Felicium',
      'To Rule in Hell',
      'Kahless The Greatest Warrior of Them All',
    ]);
  });

  it('deals the same draw deck and dilemma pile on every reset', async () => {
    await deal();
    const first = saved();
    const order = (t: typeof first) => [t.table.drawDeck.map(t.nameOf), t.table.dilemmaPile.map(t.nameOf)];
    const before = order(first);
    localStorage.clear();
    await deal();
    expect(order(saved())).toEqual(before);
  });

  // #3279: every offer shows in the closed stack, and its card in sight carries the ability mark too (#3115).
  // The closed hand is one button, so it holds a mark, and the open one the icon button.
  const badgeNames = () => {
    const { table, nameOf } = saved();
    const cards = [...table.missions.map((m: { mission: unknown }) => m.mission), ...table.hand] as { id: string; key: string }[];
    const ids = new Set(
      [...screen.queryAllByTestId('table-card-use'), ...screen.queryAllByTestId('table-card-use-mark')].map((b) =>
        b.getAttribute('data-use-card'),
      ),
    );
    return cards.filter((c) => ids.has(c.id)).map(nameOf);
  };
  const badgeOf = (name: RegExp) => screen.getAllByTestId('table-card-use').find((b) => name.test(b.getAttribute('aria-label') ?? ''))!;

  const stackCount = () => screen.getByTestId('trigger-offers-count').textContent;
  const playableIds = () => new Set([...document.querySelectorAll('[data-playable]')].map((el) => el.getAttribute('data-playable')));

  it('offers Forge Settlement, Boreth, Kreetassa and Levin at Draw 7 in the closed stack and on their cards, and only Forge Settlement at the next turn', async () => {
    await deal();
    fireEvent.click(screen.getByTestId('draw-opening-hand'));
    expect(badgeNames()).toEqual([
      'Ceti Alpha V Forge Settlement',
      'Boreth Place of Questions',
      'Kreetassa Perform Intricate Ritual',
      'Levin',
    ]);
    // The stack is closed: an optional offer never opens it by itself.
    expect(stackCount()).toBe('4');
    expect(screen.queryByTestId('trigger-offers')).toBeNull();
    expect(chipNames()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Go to orders' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next turn' }));
    expect(badgeNames()).toEqual(['Ceti Alpha V Forge Settlement']);
    expect(screen.getByTestId('trigger-offers-stack')).toBeTruthy();
    expect(screen.queryByTestId('trigger-offers')).toBeNull();
    expect(JSON.parse(localStorage.getItem(KEY)!).log.map((e: { kind: string }) => e.kind)).not.toContain('triggerSkipped');
  });

  it('declines every offer with one Pass, which leaves the counters and the segment, and one undo brings them back', async () => {
    await deal();
    fireEvent.click(screen.getByTestId('draw-opening-hand'));
    const before = saved().table;
    const logLength = JSON.parse(localStorage.getItem(KEY)!).log.length;
    const ringsBefore = playableIds().size;
    fireEvent.click(screen.getByTestId('trigger-offers-open'));
    fireEvent.click(screen.getByTestId('trigger-offers-pass'));
    expect(screen.queryByTestId('trigger-offers-stack')).toBeNull();
    expect(badgeNames()).toEqual([]);
    const after = saved().table;
    expect(after.segment).toBe(before.segment);
    // The counters derive from the log, and Pass adds one `triggersPassed` entry, which spends none.
    const log = JSON.parse(localStorage.getItem(KEY)!).log as { kind: string }[];
    expect(log.slice(logLength).map((e) => e.kind)).toEqual(['triggersPassed']);
    // The hand reads as in play and draw: more cards ring than the one source card of the start of the turn (#3259).
    expect(playableIds().size).toBeGreaterThan(ringsBefore);
    fireEvent.click(screen.getByRole('button', { name: /^Undo/ }));
    expect(stackCount()).toBe('4');
    expect(badgeNames()).toHaveLength(4);
  });

  it('takes an offer with Use in the stack, which clears the mark of its card', async () => {
    await deal();
    fireEvent.click(screen.getByTestId('draw-opening-hand'));
    fireEvent.click(screen.getByTestId('trigger-offers-open'));
    fireEvent.click(screen.getByRole('button', { name: 'Use Levin' }));
    expect(badgeNames()).not.toContain('Levin');
    expect(chipNames()).not.toContain('Levin');
  });

  it('takes the offer with a tap on the badge, which then goes, and the others stay', async () => {
    await deal();
    fireEvent.click(screen.getByTestId('draw-opening-hand'));
    fireEvent.click(screen.getByTestId('hand-closed-fan'));
    fireEvent.click(badgeOf(/^Levin:/));
    expect(saved().table.hand.map(saved().nameOf)).not.toContain('Levin');
    expect(badgeNames()).not.toContain('Levin');
    expect(screen.queryByTestId('trigger-offers-open')?.getAttribute('aria-label') ?? '').not.toContain('Levin');
  });

  it('ends the offers with the next action, and logs no skip', async () => {
    await deal();
    fireEvent.click(screen.getByTestId('draw-opening-hand'));
    fireEvent.click(screen.getByRole('button', { name: 'Go to orders' }));
    expect(badgeNames()).toEqual([]);
    expect(screen.queryByTestId('trigger-offers-stack')).toBeNull();
    expect(JSON.parse(localStorage.getItem(KEY)!).log.map((e: { kind: string }) => e.kind)).not.toContain('triggerSkipped');
  });
});
