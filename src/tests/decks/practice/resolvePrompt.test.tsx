// The prompt mode of a resolving event (#1870): `presentationOf`, the candidate row and the prompt alone.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  DiscardPrompt,
  ResolveCandidates,
  ResolveChoiceCarousel,
  ResolvePrompt,
  presentationOf,
  type CarouselPromptStep,
} from '../../../app/decks/practice/ResolvePrompt';
import type { ResolveStep } from '../../../app/decks/practice/ResolvingPanel';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { resolveModelOf } from '../../../lib/resolveModels';
import { playModelOf } from '../../../lib/playModels';
import { TRIGGER_ROWS } from '../../../lib/triggers';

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
  it('is the prompt for a hand-arc step with no opt-in (#3160), and the panel for a draw or a download without it', () => {
    expect(resolveModelOf('Days of Atonement')?.prompt).toBeUndefined();
    expect(presentationOf(resolveModelOf('Days of Atonement'), { step: 'discardDraw', draw: 2, hand: [], onDiscardDraw: () => {} })).toBe(
      'prompt',
    );
    expect(presentationOf(undefined, bottom)).toBe('prompt');
    expect(presentationOf({}, { step: 'discardFromHand', count: 1, hand: [], onDiscard: () => {} }, true)).toBe('prompt');
    const exchange: ResolveStep = { step: 'exchange', hand: [], groups: [], onExchange: () => {} };
    expect(presentationOf(undefined, exchange)).toBe('prompt');
    expect(presentationOf(undefined, { ...exchange, handPick: 'h' }, true)).toBe('panel');
    const download: ResolveStep = { step: 'download', groups: [], available: () => true, onDownload: () => {} };
    for (const carousel of [false, true]) {
      expect(presentationOf(undefined, drawStep(), carousel)).toBe('panel');
      expect(presentationOf({}, download, carousel)).toBe('panel');
    }
    expect(presentationOf(resolveModelOf('These Are The Voyages'), undefined)).toBe('panel');
    expect(presentationOf(undefined, undefined)).toBe('panel');
  });
  it('is the carousel for the draw step with the carousel on, and the prompt for the bottom step either way (#2380)', () => {
    const voyages = resolveModelOf('These Are The Voyages');
    expect(presentationOf(voyages, drawStep(), true)).toBe('carousel');
    expect(presentationOf(voyages, drawStep(), false)).toBe('prompt');
    expect(presentationOf(voyages, bottom, true)).toBe('prompt');
    expect(presentationOf(voyages, bottom, false)).toBe('prompt');
  });
  it("is the carousel for the download and the exchange's table side with the carousel on, the panel with it off (#2464)", () => {
    const inPlace = { prompt: 'inPlace' } as const;
    const download: ResolveStep = { step: 'download', groups: [], available: () => true, onDownload: () => {} };
    const exchange: ResolveStep = { step: 'exchange', hand: [], groups: [], onExchange: () => {} };
    expect(presentationOf(resolveModelOf('Second Edition'), download, true)).toBe('carousel');
    expect(presentationOf(inPlace, download, false)).toBe('panel');
    // The hand side is on the prompt in both settings; the table side, once the hand pick is made, is not.
    expect(presentationOf(inPlace, exchange, true)).toBe('prompt');
    expect(presentationOf(inPlace, exchange, false)).toBe('prompt');
    expect(presentationOf(inPlace, { ...exchange, handPick: 'h' }, true)).toBe('carousel');
    expect(presentationOf(inPlace, { ...exchange, handPick: 'h' }, false)).toBe('panel');
    // The other steps of the panel keep it either way.
    const others: ResolveStep[] = [
      { step: 'examineTake', cards: [], take: 1, onTake: () => {} } as unknown as ResolveStep,
      { step: 'downloadCards', cards: [], onDownload: () => {} } as unknown as ResolveStep,
      { step: 'placeShip', cards: [], onPlace: () => {} } as unknown as ResolveStep,
    ];
    for (const step of others) {
      expect(presentationOf(inPlace, step, true)).toBe('panel');
      expect(presentationOf(inPlace, step, false)).toBe('panel');
    }
  });
  it("reads the row's `prompt` field, not the title (#2112)", () => {
    const steps = resolveModelOf('These Are The Voyages')!.steps;
    expect(presentationOf({ prompt: 'inPlace' }, drawStep())).toBe('prompt');
    expect(presentationOf({ prompt: 'inPlace' }, bottom)).toBe('prompt');
    expect(presentationOf({ title: 'These Are The Voyages', steps } as { prompt?: 'inPlace' }, drawStep())).toBe('panel');
  });
});

// Issue #2463: the hand-arc steps, and Miracle Working's fixed draw, on the prompt for a row that opts in.
describe('presentationOf of the hand-arc steps (#2463)', () => {
  const discardDraw: ResolveStep = { step: 'discardDraw', draw: 2, hand: [], onDiscardDraw: () => {} };
  const discard: ResolveStep = { step: 'discardFromHand', count: 2, hand: [], onDiscard: () => {} };
  const exchange: ResolveStep = { step: 'exchange', hand: [], groups: [], onExchange: () => {} };
  const fixedDraw: ResolveStep = { step: 'draw', groups: [], fixed: 4, onDraw: () => {} };
  it('is the prompt for each step on an opted-in model; without the opt-in for the hand-arc steps only (#3160)', () => {
    for (const step of [discardDraw, discard, exchange, fixedDraw]) expect(presentationOf({ prompt: 'inPlace' }, step)).toBe('prompt');
    for (const step of [discardDraw, discard, exchange]) expect(presentationOf({}, step)).toBe('prompt');
    expect(presentationOf({}, fixedDraw)).toBe('panel');
    expect(presentationOf({ prompt: 'inPlace' }, fixedDraw, true)).toBe('prompt');
    expect(presentationOf({ prompt: 'inPlace' }, { step: 'drawUpTo', max: 7, deck: 10, onDraw: () => {} })).toBe('panel');
  });
  it('opts in only the rows with a draw, a download or an exchange, on their resolve, play and trigger rows (#3160)', () => {
    for (const title of ['Miracle Working', 'Vidiian Organ Bank', 'The Crossing']) expect(resolveModelOf(title)?.prompt).toBe('inPlace');
    for (const title of ["That's the Last Time", 'Downfallen Civilization']) expect(resolveModelOf(title)?.prompt).toBeUndefined();
    for (const title of ['Niala Intelligence Asset', 'Leeta Rebel Supporter', 'Enabran Tain "Retired" Spymaster', 'Damar Martyred Outlaw'])
      expect(playModelOf(title)?.prompt).toBeUndefined();
    expect(TRIGGER_ROWS.find((r) => r.title === 'Six of Ten Invalidation Drone')?.prompt).toBe('inPlace');
  });
  it('confirms a fixed draw with no count, a discard to draw with its one pick, and offers Skip', () => {
    const onDraw = jest.fn();
    const { unmount } = render(
      <ResolvePrompt
        step={{ step: 'draw', groups: [], fixed: 4, onDraw }}
        picks={[]}

        hidden={false}
        escapeActive
        onCollapse={() => {}}
      />,
    );
    expect(screen.queryByTestId('resolve-prompt-count')).toBeNull();
    expect(screen.getByTestId('resolve-prompt-done')).toHaveTextContent('Draw 4');
    fireEvent.click(screen.getByTestId('resolve-prompt-done'));
    expect(onDraw).toHaveBeenCalledWith();
    unmount();
    const onDiscardDraw = jest.fn();
    const onSkip = jest.fn();
    render(
      <ResolvePrompt
        step={{ step: 'discardDraw', draw: 2, hand: [], onDiscardDraw }}
        picks={['h1']}

        hidden={false}
        escapeActive
        onCollapse={() => {}}
        onSkip={onSkip}
      />,
    );
    expect(screen.queryByTestId('resolve-prompt-cancel')).toBeNull();
    fireEvent.click(screen.getByTestId('resolve-prompt-skip'));
    expect(onSkip).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('resolve-prompt-done'));
    expect(onDiscardDraw).toHaveBeenCalledWith('h1');
  });
});

describe('the candidate row and the prompt (#1870)', () => {
  it('keeps a cost-0 candidate enabled, and Draw 0 dispatches its id', () => {
    const onDraw = jest.fn();
    const step = drawStep(onDraw);
    const onPick = jest.fn();
    const { rerender } = render(
      <>
        <ResolvePrompt step={step} picks={[]} hidden={false} escapeActive onCollapse={() => {}} onCancel={() => {}} />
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
        <ResolvePrompt step={step} picks={['p0']} hidden={false} escapeActive onCollapse={() => {}} onCancel={() => {}} />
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
    const props = { step: drawStep(), picks: [], escapeActive: true, onCollapse, onCancel: () => {} };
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
    render(<DiscardPrompt count={2} picks={picks} hidden={false} escapeActive onDiscard={onDiscard} onCancel={onCancel} />);

  it('asks for the excess, counts the picks, and enables Discard only at the count', () => {
    const { rerender } = prompt([]);
    expect(screen.getByTestId('discard-prompt-task')).toHaveTextContent('Discard 2 cards');
    expect(screen.getByTestId('discard-prompt-count')).toHaveTextContent('0 of 2');
    expect(screen.getByTestId('discard-prompt-done')).toBeDisabled();
    rerender(<DiscardPrompt count={2} picks={['a']} hidden={false} escapeActive onDiscard={() => {}} onCancel={() => {}} />);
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
    rerender(<DiscardPrompt count={2} picks={[]} hidden escapeActive onDiscard={() => {}} onCancel={onCancel} />);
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
    step: CarouselPromptStep;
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

  // #2464: the download and the exchange's table side in the same carousel, with the panel's task, label and dimming.
  const group = (cards: [string, string][]) => [
    {
      key: 'awayTeam-0',
      label: 'Away team at Earth',
      place: 'Earth',
      cards: cards.map(([id, name]) => ({ id, name, affiliation: 'federation', card: personnel(id, name, '2') })),
    },
  ];

  it('downloads: a personnel with no copy is dimmed and takes no pick, Download calls onDownload (#2464)', () => {
    const onDownload = jest.fn();
    render(
      <Harness
        step={{
          step: 'download',
          groups: group([
            ['p0', 'Ensign Zero'],
            ['p1', 'Ensign One'],
          ]),
          available: (id) => id === 'p1',
          onDownload,
        }}
      />,
    );
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Choose one of your personnel: download a copy from the draw deck');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Earth · no copy in the draw deck');
    expect(middle()).toHaveAttribute('data-available', 'false');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    fireEvent.click(screen.getByRole('button', { name: /Show Ensign One/ }));
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Earth · copy in deck');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Download');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(onDownload).toHaveBeenCalledWith('p1');
  });

  it('replaces at the table side of The Crossing: a personnel that does not match the hand pick is dimmed (#2464)', () => {
    const onExchange = jest.fn();
    render(
      <Harness
        step={{
          step: 'exchange',
          hand: [],
          handPick: 'h',
          groups: group([
            ['p0', 'Ensign Zero'],
            ['p1', 'Ensign One'],
          ]),
          replace: { matches: (_hand: string, id: string) => id === 'p1' },
          onExchange,
        }}
      />,
    );
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Choose the personnel to replace');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Earth · to the discard pile');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    fireEvent.click(screen.getByRole('button', { name: /Show Ensign One/ }));
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Replace');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(onExchange).toHaveBeenCalledWith('h', 'p1');
  });

  it('exchanges at the table side of Vidiian Organ Bank, labelled to the hand (#2464)', () => {
    const onExchange = jest.fn();
    render(<Harness step={{ step: 'exchange', hand: [], handPick: 'h', groups: group([['p0', 'Ensign Zero']]), onExchange }} />);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Choose the personnel to exchange');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Earth · to the hand');
    fireEvent.click(middle());
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(onExchange).toHaveBeenCalledWith('h', 'p0');
  });
});
