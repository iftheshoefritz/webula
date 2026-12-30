// Issue #2968: the page itself, not only the readers, knows the order of the completed missions. The attribute bands and the
// ship ranges read a table that `PracticeTable` builds field by field, so a field it leaves out never shows. Columbia The
// Second Warp Five Ship is "attributes +1" while "the first mission you completed this game was a space mission".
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
import { render, act } from '@testing-library/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';

const KEY = 'practiceGame:fixture=piles';
const COLUMBIA = 'Columbia The Second Warp Five Ship';

describe('the first completed mission on the page (#2968)', () => {
  beforeEach(() => {
    localStorage.clear();
    // The old setting "Apply card text to attributes" (#1668), stored off on this device: since #3096 nothing reads it, and
    // the card text applies.
    localStorage.setItem('practice-card-text-attributes', 'false');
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

  const open = async (params: string) => {
    mockSearchParamsValue = new URLSearchParams(params);
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<PracticeDrawPage />);
    });
    return view;
  };

  // `?fixture=piles` with Columbia as the crewed ship at Bilana System (mission 2), a space mission, which has moved, and
  // with `completions` the completed missions. The text of the ship on the page.
  const shipText = async (completions: number[]) => {
    (await open('fixture=piles&reset=1&menu=0')).unmount();
    const game = JSON.parse(localStorage.getItem(KEY)!);
    const row = mockData.find((r) => r.originalName === COLUMBIA);
    // A fixture's save with another deck than the deal loads only as a deck of the player.
    game.source = 'drive';
    game.dealtDeck[row.collectorsinfo] = { count: 1, row: { ...row, count: 1, pile: 'draw' } };
    const ship = game.table.missions[2].ships[0];
    ship.key = row.collectorsinfo;
    game.table.rangeUsed = { [ship.id]: 2 };
    if (completions.length) game.table.completions = completions;
    for (const i of completions) if (game.table.missions[i]) game.table.missions[i].completed = true;
    localStorage.setItem(KEY, JSON.stringify(game));
    const view = await open('fixture=piles&menu=0');
    const text = view.container.querySelector(`[data-zone="crew-${ship.id}"]`)!.textContent;
    view.unmount();
    return text;
  };

  it('shows Columbia attributes +1 after a space mission first, and the printed ones after a planet mission', async () => {
    // The range left of Range 6, 2 used, then Weapons 5 and Shields 5, each +1.
    expect(await shipText([2])).toMatch(/^566/);
    // Moab IV (mission 0) is a planet mission.
    expect(await shipText([0])).toMatch(/^455/);
    expect(await shipText([])).toMatch(/^455/);
  });

  it('drops a malformed order of a saved game', async () => {
    expect(await shipText('x' as unknown as number[])).toMatch(/^455/);
  });
});
