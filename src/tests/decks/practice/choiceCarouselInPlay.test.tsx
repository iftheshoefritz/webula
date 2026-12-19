// The steps of the resolving panel that pick cards in play, in the choice mode of the carousel (#2383, of #2363):
// `destroyEvent`, `removeDilemma` and `removeDamage`. With "Search piles in a carousel" on, each Confirm hands the
// step's callback the same ids the panel's button does, each card is labelled with its place, and with nothing to
// pick, or with the setting off, the panel is as it was. `inPlayPlaceOf` names the place.
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { ResolvingPanel, choosesInCarousel, type ResolveStep } from '../../../app/decks/practice/ResolvingPanel';
import { inPlayPlaceOf } from '../../../app/decks/practice/orders';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';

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
const SHIP = card('ship', 'Invented Ship', 'ship');
const PLACES: Record<string, string> = { a: 'in your core', b: 'on Invented Planet', c: 'on Invented Ship' };
const placeOf = (id: string) => PLACES[id];

function panel(step: ResolveStep, carousel: boolean) {
  return render(
    <DndContext>
      <ResolvingPanel instance={SOURCE} hidden={false} escapeActive onViewTable={jest.fn()} step={step} carouselOn={carousel} />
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

describe('choosesInCarousel, the cards in play (#2383)', () => {
  it('names destroyEvent, removeDilemma and removeDamage while they have a card to pick', () => {
    expect(choosesInCarousel({ step: 'destroyEvent', events: [A], onDestroy: () => {} })).toBe(true);
    expect(choosesInCarousel({ step: 'destroyEvent', events: [], onDestroy: () => {} })).toBe(false);
    expect(choosesInCarousel({ step: 'removeDilemma', cards: [A], onRemove: () => {} })).toBe(true);
    expect(choosesInCarousel({ step: 'removeDilemma', cards: [], onRemove: () => {} })).toBe(false);
    expect(choosesInCarousel({ step: 'removeDamage', ships: [SHIP], cards: [A], onRemove: () => {} })).toBe(true);
    expect(choosesInCarousel({ step: 'removeDamage', ships: [SHIP], cards: [], onRemove: () => {} })).toBe(false);
  });
});

describe('destroyEvent in the carousel (#2383)', () => {
  const step = (onDestroy: jest.Mock): ResolveStep => ({ step: 'destroyEvent', events: [A, B, C], placeOf, onDestroy });

  it('hands onDestroy the id the panel does, with each event labelled with its place', () => {
    const fromPanel = jest.fn();
    const { unmount } = panel(step(fromPanel), false);
    expect(carouselShown()).toBeNull();
    panelPick('b');
    fireEvent.click(screen.getByTestId('resolve-destroy-event'));
    unmount();

    const fromCarousel = jest.fn();
    panel(step(fromCarousel), true);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Destroy an event');
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('0 of 1');
    expect(confirm()).toBeDisabled();
    pick('Beta');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('on Invented Planet');
    expect(confirm()).toHaveTextContent('Destroy Beta');
    fireEvent.click(confirm());
    expect(fromCarousel.mock.calls).toEqual(fromPanel.mock.calls);
    expect(fromCarousel).toHaveBeenCalledWith('b');
  });

  it('a second pick replaces the first', () => {
    const onDestroy = jest.fn();
    panel(step(onDestroy), true);
    pick('Alpha');
    pick('Gamma');
    expect(screen.getByTestId('pile-carousel-choice-count')).toHaveTextContent('1 of 1');
    fireEvent.click(confirm());
    expect(onDestroy).toHaveBeenCalledWith('c');
  });

  it('with no event in play keeps the panel and its Done', () => {
    const onDestroy = jest.fn();
    panel({ step: 'destroyEvent', events: [], onDestroy }, true);
    expect(carouselShown()).toBeNull();
    fireEvent.click(screen.getByTestId('resolve-destroy-event'));
    expect(onDestroy).toHaveBeenCalledWith();
  });

  it('Close goes back to the panel with the pick kept, and "Choose in the carousel" opens it again', () => {
    const onDestroy = jest.fn();
    panel(step(onDestroy), true);
    pick('Gamma');
    fireEvent.click(screen.getByTestId('panel-close'));
    expect(carouselShown()).toBeNull();
    expect(screen.getByTestId('resolve-destroy-event')).toHaveTextContent('Destroy Gamma');
    fireEvent.click(screen.getByTestId('resolve-carousel-open'));
    expect(confirm()).toHaveTextContent('Destroy Gamma');
  });
});

describe('removeDilemma in the carousel (#2383)', () => {
  it('hands onRemove the id the panel does', () => {
    const fromPanel = jest.fn();
    const { unmount } = panel({ step: 'removeDilemma', cards: [A, B], placeOf, onRemove: fromPanel }, false);
    panelPick('a');
    fireEvent.click(screen.getByTestId('resolve-remove-dilemma'));
    unmount();

    const fromCarousel = jest.fn();
    panel({ step: 'removeDilemma', cards: [A, B], placeOf, onRemove: fromCarousel }, true);
    pick('Alpha');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('in your core');
    expect(confirm()).toHaveTextContent('Remove from the game');
    fireEvent.click(confirm());
    expect(fromCarousel.mock.calls).toEqual(fromPanel.mock.calls);
    expect(fromCarousel).toHaveBeenCalledWith('a');
  });
});

describe('removeDamage in the carousel (#2383)', () => {
  it('hands onRemove the ids the panel does', () => {
    const fromPanel = jest.fn();
    const { unmount } = panel({ step: 'removeDamage', ships: [SHIP], cards: [C, A], placeOf, onRemove: fromPanel }, false);
    panelPick('c');
    fireEvent.click(screen.getByTestId('resolve-remove-damage'));
    unmount();

    const fromCarousel = jest.fn();
    panel({ step: 'removeDamage', ships: [SHIP], cards: [C, A], placeOf, onRemove: fromCarousel }, true);
    expect(screen.getByTestId('pile-carousel-task')).toHaveTextContent('Remove a Damage card from Invented Ship');
    pick('Gamma');
    expect(screen.getByTestId('pile-carousel-label')).toHaveTextContent('on Invented Ship');
    fireEvent.click(confirm());
    expect(fromCarousel.mock.calls).toEqual(fromPanel.mock.calls);
    expect(fromCarousel).toHaveBeenCalledWith(['c']);
  });

  it('with no Damage card keeps the panel and its Continue', () => {
    const onRemove = jest.fn();
    panel({ step: 'removeDamage', ships: [SHIP], cards: [], onRemove }, true);
    expect(carouselShown()).toBeNull();
    fireEvent.click(screen.getByTestId('resolve-remove-damage'));
    expect(onRemove).toHaveBeenCalledWith([]);
  });
});

describe('inPlayPlaceOf (#2383)', () => {
  it('names the core, the mission card or the ship a card in play is on', () => {
    const event = card('e', 'Invented Event');
    const dilemma = card('d', 'Invented Dilemma', 'dilemma');
    const damage = card('g', 'Invented Damage', 'dilemma');
    const mission = { ...card('m', 'Invented Planet', 'mission'), placedOn: [dilemma] };
    const ship = { ...SHIP, placedOn: [damage] };
    const table = { core: [event], missions: [{ mission, ships: [ship] }] } as unknown as TableState;
    expect(inPlayPlaceOf(table, 'e')).toBe('in your core');
    expect(inPlayPlaceOf(table, 'd')).toBe('on Invented Planet');
    expect(inPlayPlaceOf(table, 'g')).toBe('on Invented Ship');
    expect(inPlayPlaceOf(table, 'nowhere')).toBeUndefined();
  });
});
