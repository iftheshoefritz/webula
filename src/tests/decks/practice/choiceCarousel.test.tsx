// The choice mode of the carousel (#2380, of #2363): the count, the unavailable cards, single-pick replacement,
// multi-pick toggling and no drag of the middle card.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import PileCarousel, { type CarouselChoice, nextChoicePicks } from '../../../app/decks/practice/PileCarousel';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';

const card = (id: string, name: string): CardInstance =>
  ({ id, key: id, card: { type: 'personnel', name: name.toLowerCase(), originalName: name, cost: '2' } as any } as any);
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

const CARDS = [card('a', 'Alpha'), card('b', 'Beta'), card('c', 'Gamma')];

function Harness({ choice, initial = [] }: { choice: Partial<CarouselChoice>; initial?: string[] }) {
  const [picks, setPicks] = React.useState<string[]>(initial);
  return (
    <PileCarousel
      pile="resolveChoice"
      cards={CARDS}
      selectedIds={picks}
      onToggleSelect={() => {
        throw new Error('the choice mode picks through onSelectIds');
      }}
      onSelectIds={setPicks}
      onClose={() => {}}
      choice={{ task: 'Choose', count: 1, confirm: () => 'Go', onConfirm: () => {}, ...choice }}
    />
  );
}
const middle = () => document.querySelector('[data-carousel-distance="0"] button') as HTMLElement;
const show = (name: string) => fireEvent.click(screen.getByRole('button', { name: `Show ${name}` }));

describe('nextChoicePicks (#2380)', () => {
  it('replaces a single pick, toggles a larger count up to it, and never adds an unavailable card', () => {
    expect(nextChoicePicks(['a'], 'b', 1)).toEqual(['b']);
    expect(nextChoicePicks(['a'], 'a', 1)).toEqual([]);
    expect(nextChoicePicks(['a'], 'b', 2)).toEqual(['a', 'b']);
    expect(nextChoicePicks(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
    expect(nextChoicePicks(['a', 'b'], 'a', 2)).toEqual(['b']);
    expect(nextChoicePicks([], 'a', 1, true)).toEqual([]);
    expect(nextChoicePicks(['a'], 'a', 1, true)).toEqual([]);
  });
});

describe('the choice mode of PileCarousel (#2380)', () => {
  it('puts the task, the count, Confirm and Cancel in the top bar, and has no actions row', () => {
    const onCancel = jest.fn();
    render(<Harness choice={{ task: 'Pick one', onCancel }} />);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Pick one');
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Go');
    expect(screen.getByTestId('pile-carousel-confirm')).toBeDisabled();
    expect(screen.queryByTestId('pile-carousel-actions')).toBeNull();
    expect(screen.queryByTestId('pile-size')).toBeNull();
    fireEvent.click(screen.getByTestId('pile-carousel-cancel'));
    expect(onCancel).toHaveBeenCalled();
  });

  it('shows no Cancel when the caller gives none', () => {
    render(<Harness choice={{}} />);
    expect(screen.queryByTestId('pile-carousel-cancel')).toBeNull();
  });

  it('does not drag the middle card: no data-card-id, and its id under data-choice-id', () => {
    render(<Harness choice={{}} />);
    expect(middle()).not.toHaveAttribute('data-card-id');
    expect(middle()).toHaveAttribute('data-choice-id', 'a');
    expect(document.querySelector('[data-card-id]')).toBeNull();
  });

  it('greys an unavailable card and does not pick it', () => {
    render(<Harness choice={{ unavailable: (c) => c.id === 'b' }} />);
    show('Beta');
    expect(middle()).toHaveAttribute('data-available', 'false');
    expect(middle()).toHaveAccessibleName(/^Unavailable: Beta/);
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    expect(middle()).toHaveAttribute('aria-pressed', 'false');
  });

  it('toggles a multi-pick up to the count, and hands the picks to Confirm in tap order', () => {
    const onConfirm = jest.fn();
    render(<Harness choice={{ count: 2, onConfirm, confirm: (p) => `Take ${p.length}` }} />);
    show('Gamma');
    fireEvent.click(middle());
    show('Beta');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('2 of 2');
    expect(screen.getAllByTestId('pile-carousel-selected-mark')).toHaveLength(2);
    show('Alpha');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('2 of 2');
    const confirm = screen.getByTestId('pile-carousel-confirm');
    expect(confirm).toHaveTextContent('Take 2');
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith(['c', 'b']);
  });

  it('accepts fewer picks than the count down to `min`', () => {
    // With no pick, an optional choice shows "Choose none" in Confirm's place (#2365).
    render(<Harness choice={{ count: 3, min: 1 }} initial={['a']} />);
    expect(screen.getByTestId('pile-carousel-confirm')).not.toBeDisabled();
  });

  it('shows the label of the middle card under it', () => {
    render(<Harness choice={{ labelOf: (c) => `label of ${c.id}` }} />);
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('label of a');
    show('Beta');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('label of b');
    expect(middle()).toHaveAccessibleName('Pick Beta, label of b');
  });

  describe('"Choose none" of an optional choice (#2365)', () => {
    it('shows in place of Confirm while no card is picked, and confirms no pick', () => {
      const onConfirm = jest.fn();
      render(<Harness choice={{ min: 0, onConfirm }} />);
      expect(screen.getByTestId('pile-carousel-none')).toHaveTextContent('Choose none');
      expect(screen.queryByTestId('pile-carousel-confirm')).toBeNull();
      fireEvent.click(screen.getByTestId('pile-carousel-none'));
      expect(onConfirm).toHaveBeenCalledWith([]);
    });

    it('gives way to Confirm with a pick, and comes back when the pick is undone', () => {
      const onConfirm = jest.fn();
      render(<Harness choice={{ min: 0, onConfirm, confirm: (picks) => `Go ${picks.length}` }} />);
      fireEvent.click(middle());
      expect(screen.queryByTestId('pile-carousel-none')).toBeNull();
      expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Go 1');
      fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
      expect(onConfirm).toHaveBeenCalledWith(['a']);
      fireEvent.click(middle());
      expect(screen.getByTestId('pile-carousel-none')).toBeInTheDocument();
    });

    it('does not show for a required choice', () => {
      render(<Harness choice={{}} />);
      expect(screen.queryByTestId('pile-carousel-none')).toBeNull();
      render(<Harness choice={{ count: 2, min: 1 }} />);
      expect(screen.queryByTestId('pile-carousel-none')).toBeNull();
    });
  });
});
