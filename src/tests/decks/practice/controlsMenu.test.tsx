let mockSearchParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockSearchParams,
}));

// One stable array: a fresh `data` each render would rerun the page's deck load forever.
const mockData: unknown[] = [];
jest.mock('../../../hooks/useDataFetching', () => ({
  __esModule: true,
  default: () => ({ data: mockData, loading: false }),
}));

jest.mock('../../../app/decks/deckBuilderUtils', () => ({
  ...jest.requireActual('../../../app/decks/deckBuilderUtils'),
  shuffleArray: jest.fn((arr) => arr),
}));

jest.mock('react-icons/fa', () => ({
  FaLayerGroup: () => null,
  FaMobileAlt: () => null,
  FaForward: () => null,
}));

jest.mock('next/link', () => {
  return function MockLink({ children, href }: { children: React.ReactNode; href: string }) {
    return <a href={href}>{children}</a>;
  };
});

import React from 'react';
import { render, screen, act, fireEvent, within } from '@testing-library/react';
import PracticeDrawPage from '../../../app/decks/practice/PracticeTable';
import { CONTROL_ROWS } from '../../../app/decks/practice/controls';

const row = (collectorsinfo: string, originalName: string, type: string) => ({
  collectorsinfo,
  originalName,
  name: originalName.toLowerCase(),
  type,
  imagefile: collectorsinfo,
});

const deck = {
  '1M001': { count: 1, row: row('1M001', 'Test Mission', 'mission') },
  '1D001': { count: 2, row: row('1D001', 'Test Dilemma', 'dilemma') },
  '1P001': { count: 8, row: row('1P001', 'Test Personnel', 'personnel') },
};

describe('the Controls item of the game menu (#1088)', () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    localStorage.clear();
    localStorage.setItem('currentDeck', JSON.stringify(deck));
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

  it('is an item of Settings & help in the game menu, and opens the Controls panel', async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    expect(within(screen.getByTestId('game-menu-splash')).queryByRole('button', { name: 'Controls' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Settings & help' }));
    fireEvent.click(within(screen.getByTestId('game-menu-splash')).getByRole('button', { name: 'Controls' }));
    expect(screen.queryByTestId('game-menu-splash')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Controls' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Controls' })).not.toBeInTheDocument();
  });

  it('has an About item in Settings & help that links to /about (#3163)', async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Settings & help' }));
    expect(within(screen.getByTestId('game-menu-settings')).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
  });

  it('opens on load with controls=1, over the table rather than the menu', async () => {
    mockSearchParams = new URLSearchParams('controls=1');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    expect(screen.getByRole('dialog', { name: 'Controls' })).toBeInTheDocument();
    expect(screen.queryByTestId('game-menu-splash')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close controls' }));
    expect(screen.queryByRole('dialog', { name: 'Controls' })).not.toBeInTheDocument();
  });

  // #3180: a new item of the menu fails here until the Controls panel names it.
  const rowText = (id: string) => CONTROL_ROWS.find((row) => row.id === id)!.touch;
  const itemNames = (container: HTMLElement) =>
    [...within(container).getAllByRole('button'), ...within(container).queryAllByRole('link')]
      .map((item) => (item.firstChild?.textContent ?? '').replace(/:\s*(On|Off)?\s*$/, '').trim())
      .filter((name) => name !== '' && name !== 'Back');

  it('names each item of the game menu in the game-menu row, and each item of Settings & help in the settings row (#3180)', async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const menuItems = itemNames(screen.getByTestId('game-menu-splash'));
    expect(menuItems).toContain('Edit current deck');
    for (const name of menuItems) expect(rowText('game-menu')).toContain(name);

    fireEvent.click(screen.getByRole('button', { name: 'Settings & help' }));
    const settingsItems = itemNames(screen.getByTestId('game-menu-settings'));
    expect(settingsItems).toContain('Lean in on a mission');
    for (const name of settingsItems) expect(rowText('settings')).toContain(name);
  });
});
