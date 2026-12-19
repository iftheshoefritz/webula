// ── Mocks (must precede imports) ────────────────────────────────────────────

jest.mock('posthog-js', () => ({ capture: jest.fn(), identify: jest.fn(), init: jest.fn() }));

let mockSearchParamsValue = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParamsValue,
}));

jest.mock('next-auth/react', () => ({
  getSession: jest.fn().mockResolvedValue(null),
  signIn: jest.fn(),
}));

jest.mock('react-icons/fa', () => new Proxy({}, { get: () => () => null }));

jest.mock('react-tooltip', () => ({ Tooltip: () => null }));

jest.mock('../../hooks/useFilterData', () => ({
  __esModule: true,
  default: jest.fn().mockReturnValue([]),
}));

// Mock heavy leaf components
jest.mock('../../components/SearchResults', () => () => null);
jest.mock('../../components/SearchBar', () => () => null);
jest.mock('../../components/SearchPills', () => () => null);
jest.mock('../../components/DeckListPile', () => () => null);
jest.mock('../../components/DeckUploader', () => () => null);
jest.mock('../../components/DrivePickerModal', () => ({ DrivePickerModal: () => null }));
jest.mock('../../components/Help', () => () => null);
jest.mock('../../components/SkillsChart', () => () => null);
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

const makeMission = (collectorsinfo: string, name: string) => ({
  collectorsinfo,
  originalName: name,
  type: 'mission',
  name,
  pile: 'mission',
  icons: '',
  keywords: '',
  count: 1,
  skills: '',
  cost: 0,
  imagefile: `mission_${collectorsinfo}`,
});

// ── Tests ────────────────────────────────────────────────────────────────────

describe('DeckBuilderClient – Mission carousel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    mockSearchParamsValue = new URLSearchParams();
  });

  it('wraps from last slot back to first when clicking Next', async () => {
    const m1 = makeMission('1U001', 'Mission Alpha');
    const m2 = makeMission('1U002', 'Mission Beta');

    localStorage.setItem(
      'currentDeck',
      JSON.stringify({
        '1U001': { count: 1, row: m1 },
        '1U002': { count: 1, row: m2 },
      }),
    );

    await act(async () => {
      render(<DeckBuilderClient data={[m1, m2] as any} columns={[]} />);
    });

    // Always 5 slots — initially showing slot 1
    expect(screen.getByText('1 / 5')).toBeInTheDocument();

    // Find the button once. A role query by name is slow on this component, and the button stays the
    // same element while the slot changes. If React replaced it, the clicks below would do nothing
    // and the slot checks would fail.
    const nextButton = screen.getByRole('button', { name: 'Next mission' });

    // Advance to the last slot (slot 5)
    fireEvent.click(nextButton);
    fireEvent.click(nextButton);
    fireEvent.click(nextButton);
    fireEvent.click(nextButton);
    expect(screen.getByText('5 / 5')).toBeInTheDocument();

    // Click Next again — should wrap to first slot
    fireEvent.click(nextButton);
    expect(screen.getByText('1 / 5')).toBeInTheDocument();
  });

  it('wraps from first slot to last when clicking Previous', async () => {
    const m1 = makeMission('1U001', 'Mission Alpha');
    const m2 = makeMission('1U002', 'Mission Beta');

    localStorage.setItem(
      'currentDeck',
      JSON.stringify({
        '1U001': { count: 1, row: m1 },
        '1U002': { count: 1, row: m2 },
      }),
    );

    await act(async () => {
      render(<DeckBuilderClient data={[m1, m2] as any} columns={[]} />);
    });

    // Always 5 slots — initially at slot 1
    expect(screen.getByText('1 / 5')).toBeInTheDocument();

    // Click Previous — should wrap to last slot (5)
    fireEvent.click(screen.getByRole('button', { name: 'Previous mission' }));
    expect(screen.getByText('5 / 5')).toBeInTheDocument();
  });

  // The index is clamped when the number of missions changes, and only then (#1309).
  it('moves to the last mission when the mission it shows is removed', async () => {
    const m1 = makeMission('1U001', 'Mission Alpha');
    const m2 = makeMission('1U002', 'Mission Beta');
    const m3 = makeMission('1U003', 'Mission Gamma');

    localStorage.setItem(
      'currentDeck',
      JSON.stringify({
        '1U001': { count: 1, row: m1 },
        '1U002': { count: 1, row: m2 },
        '1U003': { count: 1, row: m3 },
      }),
    );

    await act(async () => {
      render(<DeckBuilderClient data={[m1, m2, m3] as any} columns={[]} />);
    });

    const nextButton = screen.getByRole('button', { name: 'Next mission' });
    fireEvent.click(nextButton);
    fireEvent.click(nextButton);
    expect(screen.getByText('3 / 5')).toBeInTheDocument();

    // The desktop grid has a Remove button of its own; the carousel's comes last.
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove Mission Gamma' }).at(-1)!);
    expect(screen.getByText('2 / 5')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Remove Mission Beta' })).toHaveLength(2);

    // Next still reaches the empty slots past the last mission.
    fireEvent.click(nextButton);
    expect(screen.getByText('3 / 5')).toBeInTheDocument();
  });

  // The desktop row's Remove button is faint at rest and shows on keyboard focus (#1469).
  it('shows the desktop remove button on keyboard focus', async () => {
    const m1 = makeMission('1U001', 'Mission Alpha');

    localStorage.setItem('currentDeck', JSON.stringify({ '1U001': { count: 1, row: m1 } }));

    await act(async () => {
      render(<DeckBuilderClient data={[m1] as any} columns={[]} />);
    });

    // The desktop row comes first; the carousel's button comes last.
    const desktopRemove = screen.getAllByRole('button', { name: 'Remove Mission Alpha' })[0];
    expect(desktopRemove).toHaveClass('focus-visible:opacity-100', 'opacity-30');
    expect(desktopRemove).not.toHaveClass('opacity-0');
  });
});
