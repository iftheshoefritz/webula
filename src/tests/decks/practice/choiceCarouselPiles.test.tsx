// The steps of the resolving panel that pick cards of a pile or examined cards, in the choice mode of the carousel
// (#2382, of #2363): with "Choose cards in a carousel" on, each Confirm hands the step's callback the same ids the
// panel's button does, a second part (the ship, the bottom order, the deck of an exchange) is still asked, Close goes
// back to the panel with the picks kept, and with the setting off the panel is as it was. And the download choice
// of a play (`DownloadChoiceCarousel`).
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { ResolvingPanel, choosesInCarousel, type ResolveStep } from '../../../app/decks/practice/ResolvingPanel';
import { DownloadChoiceCarousel } from '../../../app/decks/practice/DownloadChoicePanel';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';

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

// Invented cards.
const card = (id: string, name: string, type = 'event', cost = 2): CardInstance =>
  ({
    id,
    key: id,
    face: 'up',
    card: { type, name: name.toLowerCase(), originalName: name, cost: String(cost), collectorsinfo: id, imagefile: id },
  }) as any;
const SOURCE = card('source', 'Invented Source', 'personnel');
const A = card('a', 'Alpha');
const B = card('b', 'Beta');
const C = card('c', 'Gamma');
const X = card('x', 'Xi');
const Y = card('y', 'Upsilon');

function panel(step: ResolveStep, carousel: boolean, onViewTable = jest.fn()) {
  return render(
    <DndContext>
      <ResolvingPanel instance={SOURCE} hidden={false} escapeActive onViewTable={onViewTable} step={step} carouselOn={carousel} />
    </DndContext>,
  );
}

const carouselShown = () => screen.queryByTestId('pile-carousel');
const middle = () => screen.getByTestId('pile-carousel').querySelector('[data-carousel-distance="0"] button') as HTMLElement;
// Brings the card of that name to the middle, if it is not there yet, and picks it.
const pick = (name: string) => {
  const side = screen.queryByRole('button', { name: `Show ${name}` });
  if (side) fireEvent.click(side);
  fireEvent.click(middle());
};
const confirm = () => screen.getByTestId('pile-carousel-confirm');
const panelPick = (id: string) => fireEvent.click(document.querySelector(`[data-card-choice="${id}"]`) as HTMLElement);

describe('choosesInCarousel (#2382)', () => {
  it('names the steps that pick cards of a pile or examined cards, with a card to pick', () => {
    expect(choosesInCarousel({ step: 'fromDiscard', max: 4, cards: [A], onTake: () => {} })).toBe(true);
    expect(choosesInCarousel({ step: 'fromDiscard', max: 4, cards: [], onTake: () => {} })).toBe(false);
    expect(choosesInCarousel({ step: 'fromDiscard', max: 1, cards: [A], deck: [], onTake: () => {} })).toBe(false);
    expect(choosesInCarousel({ step: 'searchDilemmaPile', cards: [A], onChoose: () => {} })).toBe(true);
    expect(choosesInCarousel({ step: 'downloadCards', cards: [A], max: 1, testText: 'an event', onDownload: () => {} })).toBe(true);
    expect(choosesInCarousel({ step: 'downloadCards', cards: [A], max: 0, testText: 'an event', onDownload: () => {} })).toBe(false);
    expect(choosesInCarousel({ step: 'downloadCards', cards: [A], max: 1, testText: 'an event', ships: [], onDownload: () => {} })).toBe(
      false,
    );
    const examine = { step: 'examineTake' as const, examined: [A, B], min: 0, max: 1, onApply: () => {} };
    expect(choosesInCarousel({ ...examine, takes: () => true })).toBe(true);
    expect(choosesInCarousel({ ...examine, takes: () => false })).toBe(false);
    expect(choosesInCarousel({ step: 'chooseOne', options: ['x'], onChoose: () => {} })).toBe(false);
  });
});

describe('fromDiscard in the carousel (#2382)', () => {
  const step = (onTake: jest.Mock): ResolveStep => ({ step: 'fromDiscard', max: 2, cards: [A, B, C], onTake });

  it('hands onTake the ids the panel does', () => {
    const fromPanel = jest.fn();
    const { unmount } = panel(step(fromPanel), false);
    expect(carouselShown()).toBeNull();
    panelPick('c');
    panelPick('a');
    fireEvent.click(screen.getByTestId('resolve-from-discard'));
    unmount();

    const fromCarousel = jest.fn();
    panel(step(fromCarousel), true);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent(
      'Take up to 2 cards from your discard pile to shuffle into your deck',
    );
    expect(screen.getByTestId('pile-carousel-none')).toHaveTextContent('Choose none');
    pick('Gamma');
    pick('Alpha');
    expect(confirm()).toHaveTextContent('Shuffle 2 into the deck');
    fireEvent.click(confirm());
    expect(fromCarousel.mock.calls).toEqual(fromPanel.mock.calls);
    expect(fromCarousel).toHaveBeenCalledWith(['c', 'a']);
  });

  it('takes none: "Choose none" (#2365) only shuffles, as the button of the panel with no pick does', () => {
    const onTake = jest.fn();
    panel(step(onTake), true);
    fireEvent.click(screen.getByTestId('pile-carousel-none'));
    expect(onTake).toHaveBeenCalledWith([]);
  });

  it('with a deck, a second carousel takes as many cards of the deck, then exchanges', () => {
    const onTake = jest.fn();
    panel({ step: 'fromDiscard', max: 2, cards: [A, B], deck: [X, Y], onTake }, true);
    pick('Beta');
    expect(confirm()).toHaveTextContent('Choose 1 of the deck');
    fireEvent.click(confirm());
    expect(onTake).not.toHaveBeenCalled();
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Choose 1 card of your deck for the discard pile');
    expect(confirm()).toBeDisabled();
    pick('Upsilon');
    expect(confirm()).toHaveTextContent('Exchange 1 and shuffle');
    fireEvent.click(confirm());
    expect(onTake).toHaveBeenCalledWith(['b'], ['y']);
  });
});

describe('searchDilemmaPile in the carousel (#2382)', () => {
  it('hands onChoose the id the panel does', () => {
    const fromPanel = jest.fn();
    const { unmount } = panel({ step: 'searchDilemmaPile', cards: [A, B, C], onChoose: fromPanel }, false);
    panelPick('b');
    fireEvent.click(screen.getByTestId('resolve-search-dilemma-pile'));
    unmount();

    const fromCarousel = jest.fn();
    panel({ step: 'searchDilemmaPile', cards: [A, B, C], onChoose: fromCarousel }, true);
    expect(confirm()).toBeDisabled();
    pick('Beta');
    expect(confirm()).toHaveTextContent('Shuffle and place on top');
    fireEvent.click(confirm());
    expect(fromCarousel.mock.calls).toEqual(fromPanel.mock.calls);
    expect(fromCarousel).toHaveBeenCalledWith('b');
  });
});

describe('searchDilemmaPile with a cost limit (#2664, Machinations)', () => {
  it('shows every dilemma, lets only those that qualify be picked, and places the pick on the stack', () => {
    const onChoose = jest.fn();
    const { unmount } = panel({ step: 'searchDilemmaPile', cards: [A, B, C], choosable: ['b'], toStack: true, onChoose }, false);
    expect(document.querySelector('[data-card-choice="a"]')).toBeDisabled();
    expect(screen.getByTestId('resolve-search-dilemma-pile')).toBeDisabled();
    panelPick('b');
    expect(screen.getByTestId('resolve-search-dilemma-pile')).toHaveTextContent('Shuffle and place on the stack');
    fireEvent.click(screen.getByTestId('resolve-search-dilemma-pile'));
    expect(onChoose).toHaveBeenCalledWith('b');
    unmount();
  });

  it('only shuffles with no dilemma that qualifies', () => {
    const onChoose = jest.fn();
    panel({ step: 'searchDilemmaPile', cards: [A, B], choosable: [], toStack: true, onChoose }, false);
    expect(screen.getByText('No dilemma in your dilemma pile has a cost the search allows: nothing to choose.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('resolve-search-dilemma-pile'));
    expect(onChoose).toHaveBeenCalledWith(undefined);
  });
});

describe('downloadCards in the carousel (#2382)', () => {
  const step = (onDownload: jest.Mock, ships?: CardInstance[]): ResolveStep => ({
    step: 'downloadCards',
    cards: [A, B, C],
    max: 2,
    testText: 'up to two events',
    ...(ships ? { placeText: 'aboard your ship', ships } : {}),
    onDownload,
  });

  it('hands onDownload the ids the panel does, with each card labelled by its cost', () => {
    const fromPanel = jest.fn();
    const { unmount } = panel(step(fromPanel), false);
    panelPick('b');
    panelPick('c');
    fireEvent.click(screen.getByTestId('resolve-download-cards'));
    unmount();

    const fromCarousel = jest.fn();
    panel(step(fromCarousel), true);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Download up to two events from your draw deck');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('cost 2');
    expect(confirm()).toBeDisabled();
    pick('Beta');
    pick('Gamma');
    expect(confirm()).toHaveTextContent('Download 2');
    fireEvent.click(confirm());
    expect(fromCarousel.mock.calls).toEqual(fromPanel.mock.calls);
  });

  it('downloads aboard the one ship', () => {
    const onDownload = jest.fn();
    panel(step(onDownload, [card('s1', 'Ship One', 'ship')]), true);
    pick('Alpha');
    fireEvent.click(confirm());
    expect(onDownload).toHaveBeenCalledWith(['a'], 's1');
  });

  it('with two ships, Confirm goes back to the panel for the ship, the picks kept', () => {
    const onDownload = jest.fn();
    panel(step(onDownload, [card('s1', 'Ship One', 'ship'), card('s2', 'Ship Two', 'ship')]), true);
    pick('Alpha');
    expect(confirm()).toHaveTextContent('Choose the ship');
    fireEvent.click(confirm());
    expect(onDownload).not.toHaveBeenCalled();
    expect(carouselShown()).toBeNull();
    expect(screen.getByTestId('resolve-download-cards-summary')).toHaveTextContent('1 of 2 chosen');
    fireEvent.click(document.querySelector('[data-ship-id="s2"]') as HTMLElement);
    fireEvent.click(screen.getByTestId('resolve-download-cards'));
    expect(onDownload).toHaveBeenCalledWith(['a'], 's2');
  });
});

describe('the take of examineTake in the carousel (#2382)', () => {
  const D1 = card('d1', 'Delta One', 'equipment');
  const D2 = card('d2', 'Delta Two');
  const D3 = card('d3', 'Delta Three', 'personnel');
  const D4 = card('d4', 'Delta Four', 'interrupt');
  const step = (onApply: jest.Mock, examined = [D1, D2, D3, D4]): ResolveStep => ({
    step: 'examineTake',
    examined,
    min: 0,
    max: 1,
    takes: (c) => c.card.type === 'event',
    testText: 'an event',
    onApply,
  });

  it('greys a card that fails the test, and with two cards or more left goes back to the panel for their order', () => {
    const fromPanel = jest.fn();
    const { unmount } = panel(step(fromPanel), false);
    panelPick('d2');
    fireEvent.click(screen.getAllByTestId('resolve-order-down')[0]);
    fireEvent.click(screen.getByTestId('resolve-examine-apply'));
    unmount();

    const fromCarousel = jest.fn();
    panel(step(fromCarousel), true);
    expect(middle()).toHaveAttribute('data-available', 'false');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('Cannot be taken');
    fireEvent.click(middle());
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    pick('Delta Two');
    expect(confirm()).toHaveTextContent('Take 1, then order the bottom');
    fireEvent.click(confirm());
    expect(fromCarousel).not.toHaveBeenCalled();
    expect(carouselShown()).toBeNull();
    expect(screen.getAllByTestId('resolve-order-card').map((li) => li.getAttribute('data-card-choice'))).toEqual(['d1', 'd3', 'd4']);
    fireEvent.click(screen.getAllByTestId('resolve-order-down')[0]);
    fireEvent.click(screen.getByTestId('resolve-examine-apply'));
    expect(fromCarousel.mock.calls).toEqual(fromPanel.mock.calls);
    expect(fromCarousel).toHaveBeenCalledWith(['d2'], ['d3', 'd1', 'd4']);
  });

  it('with one card left, Confirm applies the take and the bottom at once', () => {
    const onApply = jest.fn();
    panel(step(onApply, [D1, D2]), true);
    pick('Delta Two');
    expect(confirm()).toHaveTextContent('Take 1, place 1 on bottom');
    fireEvent.click(confirm());
    expect(onApply).toHaveBeenCalledWith(['d2'], ['d1']);
  });
});

describe('Close and Escape of a step carousel (#2382)', () => {
  it('go back to the panel with the picks kept, and "Choose in the carousel" opens it again', () => {
    const onViewTable = jest.fn();
    const onChoose = jest.fn();
    panel({ step: 'searchDilemmaPile', cards: [A, B, C], onChoose }, true, onViewTable);
    expect(screen.queryByTestId('resolve-carousel-open')).toBeNull();
    pick('Gamma');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(carouselShown()).toBeNull();
    expect(onViewTable).not.toHaveBeenCalled();
    expect(document.querySelector('[data-card-choice="c"]')).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('resolve-carousel-open'));
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    fireEvent.click(screen.getByTestId('panel-close'));
    expect(carouselShown()).toBeNull();
    // Escape on the panel collapses it, as before.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onViewTable).toHaveBeenCalledTimes(1);
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('a step with nothing to pick stays in the panel', () => {
    panel({ step: 'fromDiscard', max: 4, cards: [], onTake: jest.fn() }, true);
    expect(carouselShown()).toBeNull();
    expect(screen.queryByTestId('resolve-carousel-open')).toBeNull();
    expect(screen.getByTestId('resolve-step-from-discard')).toHaveTextContent('Your discard pile is empty');
  });
});

describe('DownloadChoiceCarousel (#2382)', () => {
  it('hands the picks to onConfirm, labels each card with its cost and discount, and Cancel closes', () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    render(
      <DownloadChoiceCarousel title="Invented Source" cards={[A, B, C]} max={2} discount={1} onConfirm={onConfirm} onClose={onClose} />,
    );
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Invented Source: download up to 2 events');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('cost 2, −1 this turn');
    expect(confirm()).toBeDisabled();
    pick('Gamma');
    pick('Alpha');
    fireEvent.click(confirm());
    expect(onConfirm).toHaveBeenCalledWith(['c', 'a']);
    fireEvent.click(screen.getByTestId('pile-carousel-cancel'));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('a "may" download in the carousel (#2382, #2365)', () => {
  it('offers "Choose none", which is the Skip of the played card', () => {
    const onEnd = jest.fn();
    const onDownload = jest.fn();
    render(
      <DndContext>
        <ResolvingPanel
          instance={SOURCE}
          hidden={false}
          escapeActive
          onViewTable={() => {}}
          carouselOn
          step={{ step: 'downloadCards', cards: [A, B], max: 2, testText: 'up to two events', onDownload }}
          played={{ condition: null, started: false, endable: true, skippable: true, onEnd }}
        />
      </DndContext>,
    );
    fireEvent.click(screen.getByTestId('pile-carousel-none'));
    expect(onEnd).toHaveBeenCalled();
    expect(onDownload).not.toHaveBeenCalled();
  });
});
