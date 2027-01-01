// #3132: the crew and the away team open in the grid panel or in the carousel, by the setting "Choose cards in a
// carousel". Both views draw the actions of `CardActions.tsx`, so they offer the same actions, labels, order and
// disabled states, apart from the ones `VIEW_ONLY_ACTIONS` marks. The page set-up is `pileCarouselCrew.test.tsx`'s.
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
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';
import { VIEW_ONLY_ACTIONS, CardActionKey } from '../../../app/decks/practice/CardActions';

const tap = async (element: Element) => {
  await act(async () => {
    fireEvent.click(element);
  });
};

// jsdom lays nothing out: give every element a size, so the carousel has room for its cards.
const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
const clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1280 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
});
afterAll(() => {
  if (clientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidth);
  if (clientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', clientHeight);
});

const saved = () => JSON.parse(localStorage.getItem('practiceGame:fixture=piles')!);

const renderPiles = async (carousel: boolean) => {
  cleanup();
  localStorage.clear();
  localStorage.setItem(PILE_CAROUSEL_KEY, JSON.stringify(carousel));
  mockSearchParamsValue = new URLSearchParams('fixture=piles&reset=1&menu=0');
  await act(async () => {
    render(<PracticeDrawPage />);
  });
};

// The two places that open in both views: the away team at Moab IV (mission 0), and the crew of the ship at Bilana
// System (mission 2).
const PLACES = {
  awayTeam: {
    open: async () => tap(screen.getByTestId('mission-pile-awayTeam-0')),
    cards: () => saved().table.missions[0].awayTeam as { id: string; key: string }[],
  },
  crew: {
    open: async () => {
      const shipId: string = saved().table.missions[2].ships[0].id;
      await tap(document.querySelector(`[data-zone="crew-${shipId}"] [data-card-id="${shipId}"]`)!);
    },
    cards: () => saved().table.missions[2].ships[0].crew as { id: string; key: string }[],
  },
};

// The actions a view draws, in order: the grid's row, or the carousel's row and then its top bar, where Shuffle sits.
// Each with its label and whether it is disabled, less the actions `VIEW_ONLY_ACTIONS` marks.
const actionsOf = (carousel: boolean) => {
  const containers = carousel
    ? [screen.getByTestId('pile-carousel-actions'), screen.getByTestId('pile-carousel-top')]
    : [screen.getByTestId('panel-controls')];
  return containers
    .flatMap((container) => Array.from(container.querySelectorAll<HTMLElement>('[data-card-action]')))
    .filter((element) => !VIEW_ONLY_ACTIONS[element.dataset.cardAction as CardActionKey])
    .map((element) => `${element.dataset.cardAction}:${element.textContent}:${(element as HTMLButtonElement).disabled ? 'off' : 'on'}`);
};

// The actions with nothing selected, then with the first card selected, then with every card selected.
const actionsThrough = async (place: keyof typeof PLACES, carousel: boolean) => {
  await renderPiles(carousel);
  await PLACES[place].open();
  const states = [actionsOf(carousel)];
  const first = PLACES[place].cards()[0].id;
  const card = carousel
    ? document.querySelector('[data-testid="pile-carousel-card"][data-carousel-distance="0"] button')!
    : document.querySelector(`[data-testid="card-list-panel-${place}"] [data-card-id="${first}"]`)!;
  await tap(card);
  states.push(actionsOf(carousel));
  await tap(screen.getByTestId('panel-select-all'));
  states.push(actionsOf(carousel));
  return states;
};

describe('The crew and the away team offer the same actions in the grid and in the carousel (#3132)', () => {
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
  });

  it.each(['awayTeam', 'crew'] as const)('the %s', async (place) => {
    const grid = await actionsThrough(place, false);
    const carousel = await actionsThrough(place, true);
    expect(carousel).toEqual(grid);
    // The lists hold the place's own actions.
    expect(grid[0].map((entry) => entry.split(':')[0])).toEqual(
      expect.arrayContaining(['attempt', 'stop', 'stopAll', 'selectAll', 'selectAtRandom', 'discard', 'shuffle']),
    );
    expect(grid[1]).not.toEqual(grid[0]);
  });

  it('marks each view-only action with its view and a reason', () => {
    for (const mark of Object.values(VIEW_ONLY_ACTIONS)) {
      expect(['grid', 'carousel']).toContain(mark!.view);
      expect(mark!.reason.length).toBeGreaterThan(0);
    }
  });

  // The Order badge (#2686) sits on a card, not in the row, in both views.
  it.each([false, true])('shows the order of the away team personnel with the carousel %s', async (carousel) => {
    await renderPiles(carousel);
    const doctor = PLACES.awayTeam.cards().find((c) => (saved().dealtDeck[c.key].row.originalName as string).startsWith('Revised Doctor'))!;
    await tap(screen.getByRole('button', { name: 'Go to orders' }));
    await PLACES.awayTeam.open();
    if (carousel) {
      const index = PLACES.awayTeam.cards().findIndex((c) => c.id === doctor.id);
      act(() => {
        fireEvent.change(screen.getByTestId('pile-carousel-slider'), { target: { value: String(index) } });
      });
    }
    const card = document.querySelector(`[data-testid="card-list-panel-awayTeam"] [data-card-id="${doctor.id}"]`)!;
    const holder = carousel ? card.closest('[data-testid="pile-carousel-card"]')! : card.parentElement!;
    const uses = Array.from(holder.querySelectorAll('[data-testid="table-card-use"]'));
    expect(uses).toHaveLength(1);
    expect(uses[0].getAttribute('aria-label')).toMatch(/^Order of /);
  });
});
