// ── Mocks (must precede imports) ────────────────────────────────────────────

jest.mock('posthog-js', () => ({ capture: jest.fn(), identify: jest.fn(), init: jest.fn() }));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock('next-auth/react', () => ({
  getSession: jest.fn().mockResolvedValue(null),
  signIn: jest.fn(),
}));

jest.mock('react-icons/fa', () => new Proxy({}, { get: () => () => null }));

jest.mock('react-tooltip', () => ({ Tooltip: () => null }));

const mockUseFilterData = jest.fn().mockReturnValue([]);
jest.mock('../../hooks/useFilterData', () => ({
  __esModule: true,
  default: (...args: any[]) => mockUseFilterData(...args),
}));

// The SearchBar forwards its ref to its input, as the real one does.
jest.mock('../../components/SearchBar', () => {
  const R = jest.requireActual('react');
  return R.forwardRef(function MockSearchBar(_props: unknown, ref: React.Ref<HTMLInputElement>) {
    return <input ref={ref} data-testid="search-input" />;
  });
});
// The skill "+" lives in SkillsChart; this stand-in calls its handler as an "Any HQ" choice does.
jest.mock('../../components/SkillsChart', () => ({
  __esModule: true,
  default: ({ onSkillSearch }: { onSkillSearch: (skill: string, hq: string | null) => void }) => (
    <button onClick={() => onSkillSearch('biology', null)}>search biology</button>
  ),
}));
jest.mock('../../components/SearchResults', () => () => null);
jest.mock('../../components/SearchPills', () => () => null);
jest.mock('../../components/DeckListPile', () => () => null);
jest.mock('../../components/DeckUploader', () => () => null);
jest.mock('../../components/DrivePickerModal', () => ({ DrivePickerModal: () => null }));
jest.mock('../../components/Help', () => () => null);
jest.mock('../../components/PileAggregateCostChart', () => () => null);
jest.mock('../../components/IconPill', () => () => null);

jest.mock(
  'next/link',
  () =>
    function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
      return <a href={href}>{children}</a>;
    },
);

// ── Imports ──────────────────────────────────────────────────────────────────

import React from 'react';
import { render, act, screen, fireEvent } from '@testing-library/react';
import DeckBuilderClient from '../../components/DeckBuilderClient';

// ── Helpers ──────────────────────────────────────────────────────────────────

const card = {
  collectorsinfo: '1U001',
  originalName: 'Person 1U001',
  type: 'personnel',
  name: 'person 1U001',
  pile: 'drawDeck',
  icons: '',
  keywords: 'maquis',
  count: 1,
  skills: 'biology',
  cost: 0,
  imagefile: 'person_1U001',
};

function setDesktop(desktop: boolean) {
  (window.matchMedia as jest.Mock).mockImplementation((query: string) => ({
    matches: desktop && query === '(min-width: 1024px)',
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }));
}

async function renderDeck() {
  localStorage.setItem('currentDeck', JSON.stringify({ '1U001': { count: 1, row: card } }));
  localStorage.setItem('analysisCollapsed', JSON.stringify({ 'Personnel skills': false, Keywords: false, Icons: true, Costs: true }));
  await act(async () => {
    render(<DeckBuilderClient data={[card] as any} columns={[]} />);
  });
}

function lastQuery() {
  return mockUseFilterData.mock.calls[mockUseFilterData.mock.calls.length - 1][3];
}

async function flushFrame() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
  });
}

const searchBiology = () => fireEvent.click(screen.getByRole('button', { name: 'search biology' }));
const searchMaquis = () => {
  fireEvent.click(screen.getByRole('button', { name: /search personnel with keyword maquis/i }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Any HQ' }));
};

// ── Tests ────────────────────────────────────────────────────────────────────

describe('DeckBuilderClient – an analysis "+" search focuses the visible search input (#1305)', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    jest.clearAllMocks();
    mockUseFilterData.mockReturnValue([]);
    localStorage.clear();
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  describe.each([
    ['a skill', searchBiology, 'type:personnel skills:biology'],
    ['a keyword', searchMaquis, 'type:personnel keywords:"maquis"'],
  ])('%s "+"', (_name, search, query) => {
    it('on a desktop, focuses the one input, in the desktop left column', async () => {
      setDesktop(true);
      await renderDeck();

      search();
      await flushFrame();

      expect(lastQuery()).toBe(query);
      const inputs = screen.getAllByTestId('search-input');
      expect(inputs).toHaveLength(1);
      expect(document.activeElement).toBe(inputs[0]);
      expect(inputs[0].closest('.hidden.lg\\:flex')).not.toBeNull();
    });

    it('below lg, focuses the one input, in the mobile full-page search', async () => {
      setDesktop(false);
      await renderDeck();

      search();
      await flushFrame();

      expect(lastQuery()).toBe(query);
      const inputs = screen.getAllByTestId('search-input');
      expect(inputs).toHaveLength(1);
      expect(document.activeElement).toBe(inputs[0]);
      expect(inputs[0].closest('.lg\\:hidden')).not.toBeNull();
    });
  });

  it('on a desktop, mounts no mobile deck view or tab bar', async () => {
    setDesktop(true);
    await renderDeck();

    expect(screen.queryByRole('button', { name: 'Analysis' })).toBeNull();
    expect(document.querySelector('.lg\\:hidden.fixed')).toBeNull();
  });
});
