// The personnel on the table in the choice mode of the carousel (#2381, of #2363): the resolving panel's `draw`
// (Miracle Working), `download` (Second Edition) and the table side of `exchange` (Vidiian Organ Bank, The Crossing),
// and Common Purpose's choice. Each Confirm hands the step's callback the same ids the panel does. Invented cards.
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ResolvingPanel, type ResolveStep } from '../../../app/decks/practice/ResolvingPanel';
import { PersonnelChoiceCarouselPanel, PersonnelChoicePanel } from '../../../app/decks/practice/PersonnelChoicePanel';
import type { PersonnelCandidateGroup } from '../../../app/decks/practice/personnelChoice';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';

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

const card = (id: string, name: string, cost = '2', affiliation = 'federation'): CardInstance =>
  ({ id, key: id, face: 'up', card: { type: 'personnel', name: name.toLowerCase(), originalName: name, cost, affiliation } as any }) as any;
const EVENT = {
  id: 'ev',
  key: 'ev',
  face: 'up',
  card: { type: 'event', name: 'invented event', originalName: 'Invented Event', cost: '1' },
} as any as CardInstance;

const ANN = card('ann', 'Ann Invented', '3');
const BO = card('bo', 'Bo Invented', '1', 'bajoran');
const CY = card('cy', 'Cy Invented', '4');
const GROUPS: PersonnelCandidateGroup[] = [
  {
    key: 'awayTeam-0',
    label: 'Away team at Moab IV',
    place: 'Moab IV',
    cards: [ANN, BO].map((c) => ({ id: c.id, name: c.card.originalName as string, affiliation: c.card.affiliation as string, card: c })),
  },
  {
    key: 'crew-ship',
    label: 'Crew of Ship at Bilana System',
    place: 'Ship at Bilana System',
    cards: [CY].map((c) => ({ id: c.id, name: c.card.originalName as string, affiliation: c.card.affiliation as string, card: c })),
  },
];
const HAND = [card('h1', 'Hal Invented'), card('h2', 'Hob Invented', '2', 'bajoran')];

const carousel = () => screen.getByTestId('pile-carousel');
const middle = () => carousel().querySelector('[data-carousel-distance="0"] button') as HTMLElement;
// Brings the named card to the middle (a tap on a side card), then picks it.
function pickInCarousel(name: string) {
  if (!middle().getAttribute('aria-label')?.includes(name))
    fireEvent.click(within(carousel()).getByRole('button', { name: `Show ${name}` }));
  expect(middle().getAttribute('aria-label')).toContain(name);
  fireEvent.click(middle());
}
const panelPick = (id: string, testId = 'resolve-personnel') =>
  fireEvent.click(screen.getAllByTestId(testId).find((b) => b.getAttribute('data-card-choice') === id)!);

const renderPanel = (step: ResolveStep, carouselOn: boolean, onCancel = jest.fn()) =>
  render(
    <ResolvingPanel
      instance={EVENT}
      hidden={false}
      escapeActive
      onDiscard={() => {}}
      onCancel={onCancel}
      onViewTable={() => {}}
      step={step}
      carouselOn={carouselOn}
    />,
  );

describe('the draw step in the carousel (#2381, Miracle Working)', () => {
  it('opens with the step, labels each personnel with its place and cost, and draws as the panel does', () => {
    const viaPanel = jest.fn();
    const { unmount } = renderPanel({ step: 'draw', groups: GROUPS, onDraw: viaPanel }, false);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    panelPick('cy');
    fireEvent.click(screen.getByTestId('resolve-draw'));
    unmount();

    const viaCarousel = jest.fn();
    renderPanel({ step: 'draw', groups: GROUPS, onDraw: viaCarousel }, true);
    expect(screen.queryAllByTestId('resolve-personnel')).toHaveLength(0);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Choose one of your personnel: draw its cost');
    pickInCarousel('Cy Invented');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Ship at Bilana System · cost 4');
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Draw 4');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(viaCarousel.mock.calls).toEqual(viaPanel.mock.calls);
    expect(viaCarousel).toHaveBeenCalledWith('cy');
  });

  it('closes back to the panel with the pick kept, and opens again from it', () => {
    const onDraw = jest.fn();
    renderPanel({ step: 'draw', groups: GROUPS, onDraw }, true);
    pickInCarousel('Ann Invented');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByTestId('resolving-panel')).toBeInTheDocument();
    expect(screen.getByTestId('resolve-carousel-pick')).toHaveTextContent('Ann Invented · cost 3');
    // The panel's own Draw acts on the same pick.
    expect(screen.getByTestId('resolve-draw')).toHaveTextContent('Draw 3');
    fireEvent.click(screen.getByTestId('resolve-carousel-open'));
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(onDraw).toHaveBeenCalledWith('ann');
  });

  it("offers the panel's Cancel in the top bar", () => {
    const onCancel = jest.fn();
    renderPanel({ step: 'draw', groups: GROUPS, onDraw: jest.fn() }, true, onCancel);
    fireEvent.click(screen.getByTestId('pile-carousel-cancel'));
    expect(onCancel).toHaveBeenCalled();
  });

  it('keeps the fixed draw in the panel', () => {
    renderPanel({ step: 'draw', groups: GROUPS, fixed: 2, onDraw: jest.fn() }, true);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByTestId('resolve-draw')).toHaveTextContent('Draw 2');
  });
});

describe('the draw of up to a personnel cost (#2916, Jadzia Dax)', () => {
  it('draws any number from 0 to the cost of the chosen personnel, no more than the deck holds', () => {
    const onDraw = jest.fn();
    renderPanel({ step: 'draw', groups: GROUPS, upTo: true, deck: 3, onDraw }, false);
    expect(screen.queryByTestId('resolve-draw-count')).toBeNull();
    panelPick('cy');
    // Cy costs 4; the deck holds 3.
    expect(screen.getByTestId('resolve-draw-count')).toHaveTextContent('3');
    expect(screen.getByTestId('resolve-draw-plus')).toBeDisabled();
    fireEvent.click(screen.getByTestId('resolve-draw-minus'));
    expect(screen.getByTestId('resolve-draw')).toHaveTextContent('Draw 2');
    fireEvent.click(screen.getByTestId('resolve-draw'));
    expect(onDraw).toHaveBeenCalledWith('cy', 2);
  });

  it('in the carousel, the confirm chooses the personnel and the panel draws', () => {
    const onDraw = jest.fn();
    renderPanel({ step: 'draw', groups: GROUPS, upTo: true, deck: 10, onDraw }, true);
    pickInCarousel('Ann Invented');
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Choose');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(onDraw).not.toHaveBeenCalled();
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByTestId('resolve-draw-count')).toHaveTextContent('3');
    fireEvent.click(screen.getByTestId('resolve-draw'));
    expect(onDraw).toHaveBeenCalledWith('ann', 3);
  });
});

describe('the download step in the carousel (#2381, Second Edition)', () => {
  const available = (id: string) => id !== 'bo';

  it('greys a personnel with no copy and downloads as the panel does', () => {
    const viaPanel = jest.fn();
    const { unmount } = renderPanel({ step: 'download', groups: GROUPS, available, onDownload: viaPanel }, false);
    panelPick('ann');
    fireEvent.click(screen.getByTestId('resolve-download'));
    unmount();

    const viaCarousel = jest.fn();
    renderPanel({ step: 'download', groups: GROUPS, available, onDownload: viaCarousel }, true);
    pickInCarousel('Bo Invented');
    expect(middle()).toHaveAttribute('data-available', 'false');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Moab IV · no copy in the draw deck');
    expect(screen.getByTestId('pile-carousel-confirm')).toBeDisabled();
    // Back to Ann, who has a copy.
    fireEvent.click(within(carousel()).getByRole('button', { name: 'Show Ann Invented' }));
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Moab IV · copy in deck');
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Download');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(viaCarousel.mock.calls).toEqual(viaPanel.mock.calls);
  });

  it('stays closed when no personnel has a copy, so the panel says so', () => {
    renderPanel({ step: 'download', groups: GROUPS, available: () => false, onDownload: jest.fn() }, true);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByTestId('resolve-download-none')).toBeInTheDocument();
  });
});

describe('the exchange step in the carousel (#2381)', () => {
  it('picks the hand side first in the panel, then the table side in the carousel, as the panel does (Vidiian Organ Bank)', () => {
    const viaPanel = jest.fn();
    const { unmount } = renderPanel({ step: 'exchange', hand: HAND, groups: GROUPS, onExchange: viaPanel }, false);
    panelPick('h1', 'resolve-hand-card');
    panelPick('cy');
    fireEvent.click(screen.getByTestId('resolve-exchange'));
    unmount();

    const viaCarousel = jest.fn();
    renderPanel({ step: 'exchange', hand: HAND, groups: GROUPS, onExchange: viaCarousel }, true);
    expect(screen.queryByTestId('pile-carousel')).toBeNull();
    expect(screen.getByTestId('resolve-carousel-open')).toBeDisabled();
    panelPick('h1', 'resolve-hand-card');
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Choose the personnel to exchange');
    pickInCarousel('Cy Invented');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Ship at Bilana System · to the hand');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(viaCarousel.mock.calls).toEqual(viaPanel.mock.calls);
    expect(viaCarousel).toHaveBeenCalledWith('h1', 'cy');
  });

  it('greys the personnel that do not match the hand pick (The Crossing)', () => {
    const onExchange = jest.fn();
    const affiliationOf = (id: string) => [...HAND, ANN, BO, CY].find((c) => c.id === id)!.card.affiliation;
    const matches = (handId: string, tableId: string) => affiliationOf(handId) === affiliationOf(tableId);
    renderPanel({ step: 'exchange', hand: HAND, groups: GROUPS, onExchange, replace: { matches } }, true);
    panelPick('h2', 'resolve-hand-card');
    pickInCarousel('Ann Invented');
    expect(middle()).toHaveAttribute('data-available', 'false');
    expect(screen.getByTestId('pile-carousel-confirm')).toBeDisabled();
    pickInCarousel('Bo Invented');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Moab IV · to the discard pile');
    expect(screen.getByTestId('pile-carousel-confirm')).toHaveTextContent('Replace');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(onExchange).toHaveBeenCalledWith('h2', 'bo');
  });
});

describe("Common Purpose's choice in the carousel (#2381)", () => {
  it('picks any number with the summary in the top bar, and confirms the ids the panel does', () => {
    const viaPanel = jest.fn();
    const { unmount } = render(<PersonnelChoicePanel title="Common Purpose" groups={GROUPS} onConfirm={viaPanel} onClose={() => {}} />);
    panelPick('ann', 'personnel-choice-card');
    panelPick('bo', 'personnel-choice-card');
    fireEvent.click(screen.getByTestId('personnel-choice-confirm'));
    unmount();

    const viaCarousel = jest.fn();
    render(<PersonnelChoiceCarouselPanel title="Common Purpose" groups={GROUPS} onConfirm={viaCarousel} onClose={() => {}} />);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Common Purpose: stop personnel');
    expect(screen.getByTestId('pile-carousel-choice-summary')).toHaveTextContent('0 personnel, 0 affiliations: +0');
    pickInCarousel('Ann Invented');
    // #3261: the line names the place alone, since the image shows the affiliation, and a screen reader hears it.
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent(/^Moab IV$/);
    expect(screen.getByRole('button', { name: 'Unpick Ann Invented, Moab IV · federation' })).toBeInTheDocument();
    pickInCarousel('Bo Invented');
    expect(screen.getByTestId('pile-carousel-choice-summary')).toHaveTextContent('2 personnel, 2 affiliations: +2');
    fireEvent.click(screen.getByTestId('pile-carousel-confirm'));
    expect(viaCarousel.mock.calls).toEqual(viaPanel.mock.calls);
  });

  it('confirms no personnel with Choose none, as the panel confirms with nothing picked', () => {
    const viaPanel = jest.fn();
    const { unmount } = render(<PersonnelChoicePanel title="Common Purpose" groups={GROUPS} onConfirm={viaPanel} onClose={() => {}} />);
    fireEvent.click(screen.getByTestId('personnel-choice-confirm'));
    unmount();
    const viaCarousel = jest.fn();
    render(<PersonnelChoiceCarouselPanel title="Common Purpose" groups={GROUPS} onConfirm={viaCarousel} onClose={() => {}} />);
    fireEvent.click(screen.getByTestId('pile-carousel-none'));
    expect(viaCarousel.mock.calls).toEqual(viaPanel.mock.calls);
  });

  it('closes with no change on Escape and on Cancel', () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    render(<PersonnelChoiceCarouselPanel title="Common Purpose" groups={GROUPS} onConfirm={onConfirm} onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('pile-carousel-cancel'));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
