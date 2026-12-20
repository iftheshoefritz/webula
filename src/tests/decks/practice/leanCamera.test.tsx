let mockParams = new URLSearchParams();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useSearchParams: () => mockParams,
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
import { render, screen, act, fireEvent } from '@testing-library/react';
import PracticeDrawPage, { PILE_CAROUSEL_KEY } from '../../../app/decks/practice/PracticeTable';
import {
  BOARD_PERSPECTIVE,
  BOARD_TILT_DEG,
  LEAN_MAX_MAGNIFICATION,
  LEAN_TILT_DEG,
  REST_CAMERA,
  leanMagnification,
  planeTiltStyle,
  projectPoint,
  solveCamera,
} from '../../../app/decks/practice/table3d';
import { LEAN_IN_KEY } from '../../../app/decks/practice/useLeanCamera';

describe('the camera over the table (#2246)', () => {
  it('writes the table of #1822 with no camera, and a translate3d with one', () => {
    const hinge = { x: 333, y: 360 };
    expect(planeTiltStyle(hinge, 10, 20).transform).toBe(`perspective(${BOARD_PERSPECTIVE}px) rotateX(${BOARD_TILT_DEG}deg)`);
    expect(planeTiltStyle(hinge, 10, 20, REST_CAMERA).transform).toBe(
      `perspective(${BOARD_PERSPECTIVE}px) translate3d(0px, 0px, 0px) rotateX(${BOARD_TILT_DEG}deg)`,
    );
    expect(planeTiltStyle(hinge, 10, 20, REST_CAMERA).transformOrigin).toBe(planeTiltStyle(hinge, 10, 20).transformOrigin);
  });

  it('draws the hinge in place at rest, and a point above it smaller and higher', () => {
    const hinge = { x: 300, y: 360 };
    expect(projectPoint(hinge, REST_CAMERA, hinge)).toEqual({ x: 300, y: 360, scale: 1 });
    const p = projectPoint(hinge, REST_CAMERA, { x: 400, y: 160 });
    expect(p.scale).toBeLessThan(1);
    expect(p.y).toBeGreaterThan(160);
    expect(p.x - 300).toBeCloseTo(100 * p.scale);
  });

  it.each([
    [{ x: 333, y: 360 }, { x: 120, y: 90 }, 1.45, LEAN_TILT_DEG],
    [{ x: 333, y: 360 }, { x: 560, y: 120 }, 1.65, LEAN_TILT_DEG],
    [{ x: 640, y: 700 }, { x: 200, y: 200 }, 2, BOARD_TILT_DEG],
    [{ x: 640, y: 700 }, { x: 900, y: 300 }, 1, 0],
  ])('puts the focus on the target at the magnification (hinge %o, focus %o, ×%d, %d°)', (hinge, focus, m, tilt) => {
    const target = { x: 333, y: 180 };
    const camera = solveCamera(hinge, focus, target, m, tilt);
    const at = projectPoint(hinge, camera, focus);
    expect(Math.abs(at.x - target.x)).toBeLessThan(1);
    expect(Math.abs(at.y - target.y)).toBeLessThan(1);
    expect(at.scale).toBeCloseTo(m);
    // A small step across the plane at the focus draws m times as long.
    const step = projectPoint(hinge, camera, { x: focus.x + 1, y: focus.y });
    expect(step.x - at.x).toBeCloseTo(m, 3);
  });

  it('leans in less on a space slot, whose ship row must fit too, and fits the room', () => {
    const room = { width: 635, height: 220 };
    const planet = leanMagnification({ width: 148, height: 72 }, room);
    const space = leanMagnification({ width: 148, height: 130 }, room);
    expect(space).toBeLessThan(planet);
    expect(130 * Math.cos((LEAN_TILT_DEG * Math.PI) / 180) * space).toBeLessThanOrEqual(room.height + 0.001);
    expect(148 * planet).toBeLessThanOrEqual(room.width);
    expect(leanMagnification({ width: 10, height: 10 }, room)).toBe(LEAN_MAX_MAGNIFICATION);
    expect(leanMagnification({ width: 0, height: 0 }, room)).toBe(1);
  });
});

const row = (collectorsinfo: string, originalName: string, type: string) => ({
  collectorsinfo,
  originalName,
  name: originalName.toLowerCase(),
  type,
  imagefile: collectorsinfo,
});

const deck = {
  '1M001': { count: 1, row: { ...row('1M001', 'Test Mission', 'mission'), missiontype: 'p' } },
  '1D001': { count: 2, row: row('1D001', 'Test Dilemma', 'dilemma') },
  '1P001': { count: 8, row: row('1P001', 'Test Personnel', 'personnel') },
};

describe('the setting "Lean in on a mission"', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('currentDeck', JSON.stringify(deck));
    mockParams = new URLSearchParams('lean=0');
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

  const transforms = () => [screen.getByTestId('tilted-board'), screen.getByTestId('tilted-bottom-row')].map((el) => el.style.transform);

  it('leaves the table as it was when off, even with ?lean', async () => {
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const [board, bottom] = transforms();
    expect(board).toBe(`perspective(${BOARD_PERSPECTIVE}px) rotateX(${BOARD_TILT_DEG}deg)`);
    expect(bottom).toBe(board);
    expect(screen.getByTestId('tilted-board').className).not.toMatch(/transition/);
  });

  it('gives the board and the bottom row one camera, leaned in on the slot', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    // jsdom lays nothing out and gives no offset parent; the parent stands in for it.
    const offsetParent = jest.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
      return this.parentElement;
    });
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    });
    const [board, bottom] = transforms();
    expect(board).toMatch(/translate3d/);
    expect(board).toMatch(new RegExp(`rotateX\\(${LEAN_TILT_DEG}deg\\)`));
    expect(bottom).toBe(board);
    expect(screen.getByTestId('tilted-board').className).toMatch(/motion-safe:transition-transform/);
    offsetParent.mockRestore();
  });

  it('is toggled in the game menu and kept in localStorage', async () => {
    localStorage.setItem(PILE_CAROUSEL_KEY, 'true');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const menuButton = screen.getByRole('button', { name: 'Game menu' });
    if (menuButton.getAttribute('aria-expanded') !== 'true') fireEvent.click(menuButton);
    fireEvent.click(screen.getByTestId('game-menu-settings-item'));
    const toggle = screen.getByTestId('game-menu-lean-in');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    expect(screen.getByTestId('game-menu-lean-in')).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem(LEAN_IN_KEY)).toBe('true');
  });

  // #2250: the leaned table opens its choices in the carousel, so the lean needs it.
  it('disables the toggle while the carousel setting is off, and says why', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'false');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const menuButton = screen.getByRole('button', { name: 'Game menu' });
    if (menuButton.getAttribute('aria-expanded') !== 'true') fireEvent.click(menuButton);
    fireEvent.click(screen.getByTestId('game-menu-settings-item'));
    const toggle = screen.getByTestId('game-menu-lean-in');
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('game-menu-lean-in-note')).toHaveTextContent('Needs Choose cards in a carousel');
    // The carousel on again restores the stored lean.
    fireEvent.click(screen.getByTestId('game-menu-pile-carousel'));
    expect(screen.getByTestId('game-menu-lean-in')).toBeEnabled();
    expect(screen.getByTestId('game-menu-lean-in')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('game-menu-lean-in-note')).toBeNull();
  });

  it('leaves the table unleaned with the lean stored on and the carousel off', async () => {
    localStorage.setItem(LEAN_IN_KEY, 'true');
    localStorage.setItem(PILE_CAROUSEL_KEY, 'false');
    await act(async () => {
      render(<PracticeDrawPage />);
    });
    const [board] = transforms();
    expect(board).toBe(`perspective(${BOARD_PERSPECTIVE}px) rotateX(${BOARD_TILT_DEG}deg)`);
    expect(localStorage.getItem(LEAN_IN_KEY)).toBe('true');
  });
});
