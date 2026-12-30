import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import ControlsPanel from '../../../app/decks/practice/ControlsPanel';
import { CONTROL_ROWS, CONTROL_SECTIONS } from '../../../app/decks/practice/controls';

const mockPointer = (fine: boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      matches: fine,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    })),
  });
};

describe('controls.ts (#1088)', () => {
  it('gives every row a unique id', () => {
    const ids = CONTROL_ROWS.map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('puts every row in a known section, with text for touch and for a mouse', () => {
    for (const row of CONTROL_ROWS) {
      expect(CONTROL_SECTIONS).toContain(row.section);
      expect(row.action).not.toBe('');
      expect(row.touch).not.toBe('');
      expect(row.mouse).not.toBe('');
    }
  });
});

describe('the rows of the table controls (#3180)', () => {
  it('holds a row for each control of the table that stands on its own, in its section', () => {
    const expected: Record<string, string> = {
      'opening-hand': 'Basics',
      'draw-card': 'Basics',
      'playable-cards': 'Basics',
      'drag-cost': 'Basics',
      'no-rules': 'Basics',
      'complete-mission': 'Missions and ships',
      'open-panel': 'Piles and panels',
      carousel: 'Piles and panels',
      'drag-out-of-panel': 'Piles and panels',
      'view-table': 'Piles and panels',
      select: 'More than one card',
      'stop-personnel': 'More than one card',
      'next-turn': 'Buttons',
      counters: 'Buttons',
      'cost-line': 'Buttons',
      abilities: 'Buttons',
      'play-target': 'Buttons',
      'discard-excess': 'Buttons',
      score: 'Buttons',
      shuffle: 'Buttons',
      'selection-buttons': 'Buttons',
      fullscreen: 'Buttons',
      'undo-redo': 'Buttons',
      'game-log': 'Buttons',
      'game-menu': 'Buttons',
      settings: 'Buttons',
    };
    for (const [id, section] of Object.entries(expected)) {
      expect(CONTROL_ROWS.find((row) => row.id === id)?.section).toBe(section);
    }
  });

  it('reads Click for a mouse where touch reads Tap', () => {
    const counters = CONTROL_ROWS.find((row) => row.id === 'counters')!;
    expect(counters.touch).toContain('Tap it');
    expect(counters.mouse).toContain('Click it');
    expect(counters.mouse).not.toMatch(/\btap\b/i);
  });
});

describe('the Mission attempt section (#1224)', () => {
  it('holds a row for each control of an attempt, the stack order and the reveal too', () => {
    const ids = CONTROL_ROWS.filter((row) => row.section === 'Mission attempt').map((row) => row.id);
    for (const id of [
      'start-attempt',
      'draw-dilemma',
      'dilemma-into-stack',
      'order-dilemma-stack',
      'face-dilemmas',
      'reveal-top-dilemma',
      'attempt-personnel-buttons',
      'attempt-full-table',
      'attempt-done',
    ]) {
      expect(ids).toContain(id);
    }
  });

  it('comes after Piles and panels and before More than one card', () => {
    const at = (section: string) => CONTROL_SECTIONS.indexOf(section as (typeof CONTROL_SECTIONS)[number]);
    expect(at('Mission attempt')).toBe(at('Piles and panels') + 1);
    expect(at('More than one card')).toBe(at('Mission attempt') + 1);
  });
});

describe('ControlsPanel (#1088)', () => {
  it('renders every row, under a heading for each section', () => {
    mockPointer(false);
    render(<ControlsPanel onClose={jest.fn()} />);
    const panel = screen.getByTestId('controls-panel');
    for (const section of CONTROL_SECTIONS) {
      expect(within(panel).getByRole('heading', { name: section })).toBeInTheDocument();
    }
    for (const row of CONTROL_ROWS) {
      const item = screen.getByTestId(`control-${row.id}`);
      expect(item).toHaveTextContent(row.action);
      expect(item).toHaveTextContent(row.touch);
    }
  });

  it('opens on the touch column on a touch device, and the switch shows the mouse column', () => {
    mockPointer(false);
    render(<ControlsPanel onClose={jest.fn()} />);
    const panel = screen.getByTestId('controls-panel');
    expect(panel).toHaveAttribute('data-column', 'touch');
    expect(screen.getByRole('button', { name: 'Touch' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Mouse' }));
    expect(panel).toHaveAttribute('data-column', 'mouse');
    const row = CONTROL_ROWS.find((r) => r.touch !== r.mouse)!;
    expect(screen.getByTestId(`control-${row.id}`)).toHaveTextContent(row.mouse);
  });

  it('opens on the mouse column with a fine pointer, every time', () => {
    mockPointer(true);
    const { unmount } = render(<ControlsPanel onClose={jest.fn()} />);
    expect(screen.getByTestId('controls-panel')).toHaveAttribute('data-column', 'mouse');
    fireEvent.click(screen.getByRole('button', { name: 'Touch' }));
    expect(screen.getByTestId('controls-panel')).toHaveAttribute('data-column', 'touch');
    unmount();

    render(<ControlsPanel onClose={jest.fn()} />);
    expect(screen.getByTestId('controls-panel')).toHaveAttribute('data-column', 'mouse');
  });

  it('closes on Escape and on a tap on the backdrop', () => {
    mockPointer(false);
    const onClose = jest.fn();
    render(<ControlsPanel onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close controls' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
