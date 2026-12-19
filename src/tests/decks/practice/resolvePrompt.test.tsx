// The prompt mode of a resolving event (#1870): `presentationOf`, the candidate row and the prompt alone.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  DiscardPrompt,
  ResolveCandidates,
  ResolveChoiceCarousel,
  ResolvePrompt,
  presentationOf,
} from '../../../app/decks/practice/ResolvePrompt';
import type { ResolveStep } from '../../../app/decks/practice/ResolvingPanel';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { resolveModelOf } from '../../../lib/resolveModels';

const personnel = (id: string, name: string, cost: string): CardInstance =>
  ({
    id,
    key: id,
    card: { type: 'personnel', name: name.toLowerCase(), originalName: name, cost, affiliation: 'federation' } as any,
  }) as any;

const drawStep = (onDraw = jest.fn()): Extract<ResolveStep, { step: 'draw' }> => ({
  step: 'draw',
  groups: [
    {
      key: 'awayTeam-0',
      label: 'Away team at Earth',
      place: 'Earth',
      cards: [
        { id: 'p0', name: 'Ensign Zero', affiliation: 'federation', card: personnel('p0', 'Ensign Zero', '0') },
        { id: 'p3', name: 'Data', affiliation: 'federation', card: personnel('p3', 'Data', '3') },
      ],
    },
  ],
  onDraw,
});

describe('presentationOf (#1870)', () => {
  const bottom: ResolveStep = { step: 'bottom', count: 3, hand: [], onPlace: () => {} };
  it('is the prompt for These Are The Voyages, in its draw and bottom steps', () => {
    expect(presentationOf(resolveModelOf('These Are The Voyages'), drawStep())).toBe('prompt');
    expect(presentationOf(resolveModelOf('These Are The Voyages'), bottom)).toBe('prompt');
  });
  it('is the panel for Miracle Working, of the same kind, for every other model, and with no step', () => {
    expect(presentationOf(resolveModelOf('Miracle Working'), { step: 'draw', groups: [], fixed: 4, onDraw: () => {} })).toBe('panel');
    expect(presentationOf(resolveModelOf('Miracle Working'), bottom)).toBe('panel');
    expect(presentationOf(resolveModelOf('Days of Atonement'), { step: 'discardDraw', draw: 2, hand: [], onDiscardDraw: () => {} })).toBe(
      'panel',
    );
    expect(presentationOf(resolveModelOf('These Are The Voyages'), undefined)).toBe('panel');
    expect(presentationOf(undefined, drawStep())).toBe('panel');
  });
  it('is the carousel for the draw step with the carousel on, and the prompt for the bottom step either way (#2380)', () => {
    const voyages = resolveModelOf('These Are The Voyages');
    expect(presentationOf(voyages, drawStep(), true)).toBe('carousel');
    expect(presentationOf(voyages, drawStep(), false)).toBe('prompt');
    expect(presentationOf(voyages, bottom, true)).toBe('prompt');
    expect(presentationOf(voyages, bottom, false)).toBe('prompt');
    expect(presentationOf(resolveModelOf('Miracle Working'), { step: 'draw', groups: [], fixed: 4, onDraw: () => {} }, true)).toBe('panel');
    expect(presentationOf(resolveModelOf('Miracle Working'), { step: 'draw', groups: [], fixed: 4, onDraw: () => {} }, false)).toBe(
      'panel',
    );
  });
  it("reads the row's `prompt` field, not the title (#2112)", () => {
    const steps = resolveModelOf('These Are The Voyages')!.steps;
    expect(presentationOf({ title: 'Invented Event', steps, prompt: 'inPlace' }, drawStep())).toBe('prompt');
    expect(presentationOf({ title: 'Invented Event', steps, prompt: 'inPlace' }, bottom)).toBe('prompt');
    expect(presentationOf({ title: 'These Are The Voyages', steps }, drawStep())).toBe('panel');
    expect(resolveModelOf('Miracle Working')?.prompt).toBeUndefined();
  });
});

describe('the candidate row and the prompt (#1870)', () => {
  it('keeps a cost-0 candidate enabled, and Draw 0 dispatches its id', () => {
    const onDraw = jest.fn();
    const step = drawStep(onDraw);
    const onPick = jest.fn();
    const { rerender } = render(
      <>
        <ResolvePrompt step={step} picks={[]} chipShown={false} hidden={false} escapeActive onCollapse={() => {}} onCancel={() => {}} />
        <ResolveCandidates step={step} picked={null} bottom={100} hidden={false} onPick={onPick} />
      </>,
    );
    const zero = screen.getAllByTestId('resolve-candidate')[0];
    expect(zero).toHaveAttribute('data-card-id', 'p0');
    expect(zero).toHaveAttribute('data-place', 'Earth');
    expect(zero).not.toBeDisabled();
    fireEvent.click(zero);
    expect(onPick).toHaveBeenCalledWith('p0');
    rerender(
      <>
        <ResolvePrompt step={step} picks={['p0']} chipShown={false} hidden={false} escapeActive onCollapse={() => {}} onCancel={() => {}} />
        <ResolveCandidates step={step} picked="p0" bottom={100} hidden={false} onPick={onPick} />
      </>,
    );
    const done = screen.getByTestId('resolve-prompt-done');
    expect(done).toHaveTextContent('Draw 0');
    expect(done).not.toBeDisabled();
    fireEvent.click(done);
    expect(onDraw).toHaveBeenCalledWith('p0');
  });

  it('hands the picks to onPlace in tap order, and hides Cancel in the bottom step', () => {
    const onPlace = jest.fn();
    render(
      <ResolvePrompt
        step={{ step: 'bottom', count: 3, hand: [], onPlace }}
        picks={['c', 'a', 'b']}
        chipShown={false}
        hidden={false}
        escapeActive
        onCollapse={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.queryByTestId('resolve-prompt-cancel')).toBeNull();
    expect(screen.getByTestId('resolve-prompt-count')).toHaveTextContent('3 of 3');
    fireEvent.click(screen.getByTestId('resolve-prompt-done'));
    expect(onPlace).toHaveBeenCalledWith(['c', 'a', 'b']);
  });

  it('collapses on Escape, and does nothing on Escape while hidden by a drag', () => {
    const onCollapse = jest.fn();
    const props = { step: drawStep(), picks: [], chipShown: false, escapeActive: true, onCollapse, onCancel: () => {} };
    const { rerender } = render(<ResolvePrompt {...props} hidden />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCollapse).not.toHaveBeenCalled();
    rerender(<ResolvePrompt {...props} hidden={false} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCollapse).toHaveBeenCalledTimes(1);
  });
});

// Issue #1928: the discard segment's prompt.
describe('the discard prompt (#1928)', () => {
  const prompt = (picks: string[], onDiscard = jest.fn(), onCancel = jest.fn()) =>
    render(
      <DiscardPrompt count={2} picks={picks} chipShown={false} hidden={false} escapeActive onDiscard={onDiscard} onCancel={onCancel} />,
    );

  it('asks for the excess, counts the picks, and enables Discard only at the count', () => {
    const { rerender } = prompt([]);
    expect(screen.getByTestId('discard-prompt-task')).toHaveTextContent('Discard 2 cards');
    expect(screen.getByTestId('discard-prompt-count')).toHaveTextContent('0 of 2');
    expect(screen.getByTestId('discard-prompt-done')).toBeDisabled();
    rerender(
      <DiscardPrompt count={2} picks={['a']} chipShown={false} hidden={false} escapeActive onDiscard={() => {}} onCancel={() => {}} />,
    );
    expect(screen.getByTestId('discard-prompt-count')).toHaveTextContent('1 of 2');
    expect(screen.getByTestId('discard-prompt-done')).toBeDisabled();
  });

  it('hands the picks to onDiscard in tap order', () => {
    const onDiscard = jest.fn();
    prompt(['b', 'a'], onDiscard);
    const done = screen.getByTestId('discard-prompt-done');
    expect(done).toHaveTextContent('Discard 2');
    fireEvent.click(done);
    expect(onDiscard).toHaveBeenCalledWith(['b', 'a']);
  });

  it('closes on Cancel and on Escape, and not on Escape while hidden by a drag', () => {
    const onCancel = jest.fn();
    const { rerender } = prompt([], jest.fn(), onCancel);
    fireEvent.click(screen.getByTestId('discard-prompt-cancel'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
    rerender(<DiscardPrompt count={2} picks={[]} chipShown={false} hidden escapeActive onDiscard={() => {}} onCancel={onCancel} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});

// Issue #2380: the draw step in the choice mode of the carousel.
describe('the draw step in the carousel (#2380)', () => {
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

  function Harness({
    step,
    onCollapse = () => {},
    onCancel = () => {},
  }: {
    step: Extract<ResolveStep, { step: 'draw' }>;
    onCollapse?: () => void;
    onCancel?: () => void;
  }) {
    const [picks, setPicks] = React.useState<string[]>([]);
    return (
      <ResolveChoiceCarousel
        step={step}
        picks={picks}
        hidden={false}
        escapeActive
        onPicks={setPicks}
        onCollapse={onCollapse}
        onCancel={onCancel}
      />
    );
  }
  const middle = () => document.querySelector('[data-carousel-distance="0"] button') as HTMLElement;

  it('shows the task, 0 of 1 and a disabled Draw, then picks the middle card and draws its cost', () => {
    const onDraw = jest.fn();
    render(<Harness step={drawStep(onDraw)} />);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Choose one of your personnel: draw its cost');
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    expect(screen.getByTestId('pile-carousel-confirm')).toBeDisabled();
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Earth · cost 0');
    // A cost-0 personnel is a valid pick: Draw 0.
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Draw 0');
    // A tap on the side card brings it to the middle; a tap there replaces the pick.
    fireEvent.click(screen.getByRole('button', { name: 'Show Data' }));
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Earth · cost 3');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Draw 3');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(onDraw).toHaveBeenCalledWith('p3');
  });

  it('collapses on Close, the backdrop and Escape, never cancels, and cancels on Cancel', () => {
    const onCollapse = jest.fn();
    const onCancel = jest.fn();
    render(<Harness step={drawStep()} onCollapse={onCollapse} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close candidates' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCollapse).toHaveBeenCalledTimes(3);
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('pile-carousel-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('has "Choose none" for a draw step that is a "may", which draws with no personnel, and none otherwise (#2365)', () => {
    const onDraw = jest.fn();
    const { unmount } = render(<Harness step={drawStep()} />);
    expect(screen.queryByTestId('pile-carousel-none')).toBeNull();
    unmount();
    render(<Harness step={{ ...drawStep(onDraw), may: true }} />);
    expect(screen.queryByTestId('pile-carousel-confirm')).toBeNull();
    fireEvent.click(screen.getByTestId('pile-carousel-none'));
    expect(onDraw).toHaveBeenCalledWith(undefined);
  });
});
