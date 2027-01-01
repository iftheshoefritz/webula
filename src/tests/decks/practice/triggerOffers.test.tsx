import React from 'react';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { OPEN_WIDTH, TriggerOffers } from '../../../app/decks/practice/TriggerOffers';
import type { TriggerOffer } from '../../../app/decks/practice/triggers';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { TRIGGER_ROWS, responseOfRow } from '../../../lib/triggers';

// Issue #1904: the trigger offers, Use and Skip. Issue #3137: a closed stack of card images above the dilemma pile,
// which a tap opens; Escape, the close button and a tap outside close it and skip nothing.

const row = (title: string) => TRIGGER_ROWS.find((r) => r.title === title)!;
const optionalRow = TRIGGER_ROWS.find((r) => !responseOfRow(r).mandatory)!;
const mandatoryRow = TRIGGER_ROWS.find((r) => responseOfRow(r).mandatory)!;
const offer = (title: string, source: string, r = row(title)): TriggerOffer => ({
  target: { entry: 3, source, row: 0, event: { kind: 'missionCompleted', n: 0 } },
  row: r,
  event: { kind: 'missionCompleted', missionIndex: 1, quadrant: 'g', type: 'p', requirements: '', involved: [] },
  source: null,
  name: title,
});
const optional = (name: string, source: string) => offer(name, source, optionalRow);
const sourced = (name: string, source: string): TriggerOffer => ({
  ...optional(name, source),
  source: { id: `card-${source}`, card: { name, imagefile: 'img' } } as unknown as CardInstance,
});

const renderOffers = (props: Partial<React.ComponentProps<typeof TriggerOffers>> & { offers: TriggerOffer[] }) =>
  render(<TriggerOffers hidden={false} escapeActive onUse={jest.fn()} onSkip={jest.fn()} {...props} />);

describe('TriggerOffers (#1904, #3137)', () => {
  it('starts closed for optional offers: the front image, the count and a polite announcement of the cards', () => {
    renderOffers({ offers: [sourced('Adapt', 'a'), sourced('Hide and Seek', 'b'), optional('Rule card', 'c')] });
    expect(screen.queryByTestId('trigger-offer-use')).toBeNull();
    expect(screen.getByTestId('trigger-offers-count').textContent).toBe('3');
    expect(screen.getByAltText('Adapt')).toBeInTheDocument();
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status.textContent).toBe('3 abilities available: Adapt, Hide and Seek, Rule card');
  });

  it('opens on a tap, and Use and Skip send that offer', () => {
    const onUse = jest.fn();
    const onSkip = jest.fn();
    const offers = [optional('Distant Exploration', 'a'), optional('Mission Accomplished', 'b')];
    renderOffers({ offers, onUse, onSkip });
    fireEvent.click(screen.getByTestId('trigger-offers-open'));
    const cards = screen.getAllByTestId('trigger-offer');
    expect(cards.map((c) => c.getAttribute('aria-label'))).toEqual([
      `Distant Exploration: ${optionalRow.text}`,
      `Mission Accomplished: ${optionalRow.text}`,
    ]);
    expect(screen.getAllByTestId('trigger-offer-use').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Use Distant Exploration',
      'Use Mission Accomplished',
    ]);
    fireEvent.click(screen.getAllByTestId('trigger-offer-use')[1]);
    expect(onUse).toHaveBeenCalledWith(offers[1]);
    fireEvent.click(screen.getAllByTestId('trigger-offer-skip')[0]);
    expect(onSkip).toHaveBeenCalledWith(offers[0]);
  });

  it('closes on Escape, the close button and a tap outside, and skips nothing', () => {
    const onSkip = jest.fn();
    const onPass = jest.fn();
    renderOffers({ offers: [optional('Distant Exploration', 'a')], onSkip, onPass, passable: true });
    for (const close of [
      () => fireEvent.keyDown(window, { key: 'Escape' }),
      () => fireEvent.click(screen.getByRole('button', { name: 'Close panel' })),
      () => fireEvent.click(screen.getByTestId('trigger-offers-backdrop')),
    ]) {
      fireEvent.click(screen.getByTestId('trigger-offers-open'));
      expect(screen.getByTestId('trigger-offer')).toBeTruthy();
      close();
      expect(screen.queryByTestId('trigger-offer')).toBeNull();
      expect(screen.getByTestId('trigger-offers-stack')).toBeTruthy();
    }
    expect(onSkip).not.toHaveBeenCalled();
    expect(onPass).not.toHaveBeenCalled();
  });

  it('opens by itself, marked mandatory, for a mandatory response', () => {
    renderOffers({ offers: [offer('Mandatory', 'a', mandatoryRow)] });
    expect(screen.getByTestId('trigger-offers-mandatory')).toBeInTheDocument();
    expect(screen.getByTestId('trigger-offer-use')).toBeInTheDocument();
  });

  // #3155: the open view is the shared popover. Only a mandatory response dims the table.
  it('dims the table for a mandatory response only, and Use is a small primary', () => {
    const { unmount } = renderOffers({ offers: [offer('Mandatory', 'a', mandatoryRow)] });
    expect(screen.getByTestId('trigger-offers-backdrop')).toHaveClass('bg-black/40');
    expect(screen.getByRole('dialog', { name: 'Mandatory response' })).toBe(screen.getByTestId('trigger-offers'));
    unmount();
    renderOffers({ offers: [optional('Distant Exploration', 'a')] });
    fireEvent.click(screen.getByTestId('trigger-offers-open'));
    expect(screen.getByTestId('trigger-offers-backdrop')).toHaveClass('bg-transparent');
    expect(screen.getByTestId('trigger-offers-backdrop')).not.toHaveClass('bg-black/40');
    expect(screen.getByTestId('trigger-offer-use')).toHaveClass('btn-primary', 'px-2', 'text-3xs', 'h-7');
  });

  it('while hidden during a drag, takes no pointer events and ignores Escape', () => {
    const { rerender } = renderOffers({ offers: [offer('Mandatory', 'a', mandatoryRow)] });
    rerender(<TriggerOffers offers={[offer('Mandatory', 'a', mandatoryRow)]} hidden escapeActive onUse={jest.fn()} onSkip={jest.fn()} />);
    expect(screen.getByTestId('trigger-offers').style.pointerEvents).toBe('none');
    expect(screen.getByTestId('trigger-offers-backdrop').style.visibility).toBe('hidden');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('trigger-offers')).toBeInTheDocument();
  });

  it('closes again for a new set of offers', () => {
    const { rerender } = renderOffers({ offers: [optional('A', 'a')] });
    fireEvent.click(screen.getByTestId('trigger-offers-open'));
    expect(screen.getByTestId('trigger-offers')).toBeTruthy();
    rerender(<TriggerOffers offers={[optional('B', 'b')]} hidden={false} escapeActive onUse={jest.fn()} onSkip={jest.fn()} />);
    expect(screen.queryByTestId('trigger-offers')).toBeNull();
  });

  // #3258: no name and no trigger text where the card image shows them; the image takes their space.
  it('shows a larger card image with no name and no trigger text', () => {
    renderOffers({ offers: [sourced('Adapt', 'a')] });
    fireEvent.click(screen.getByTestId('trigger-offers-open'));
    const card = screen.getByTestId('trigger-offer');
    expect(card).toHaveAttribute('role', 'group');
    expect(card).toHaveAttribute('aria-label', `Adapt: ${optionalRow.text}`);
    expect(card.textContent).toBe('UseSkip');
    expect(OPEN_WIDTH).toBeGreaterThan(88);
    const image = within(card).getByAltText('Adapt');
    expect(Number(image.getAttribute('width'))).toBe(OPEN_WIDTH);
    expect(screen.queryByTestId('trigger-offer-number')).toBeNull();
  });

  it('numbers two offers of one card, and no offer of a card of its own', () => {
    const twice = sourced('Adapt', 'a');
    const again: TriggerOffer = { ...twice, target: { ...twice.target, row: 1 } };
    renderOffers({ offers: [twice, again, sourced('Hide and Seek', 'b')] });
    fireEvent.click(screen.getByTestId('trigger-offers-open'));
    expect(
      screen.getAllByTestId('trigger-offer').map((c) => c.querySelector('[data-testid="trigger-offer-number"]')?.textContent ?? null),
    ).toEqual(['1', '2', null]);
  });

  it('shows a tile with the name for an offer with no card of its own', () => {
    renderOffers({ offers: [optional('Rule card', 'a')] });
    expect(screen.getByTestId('trigger-offer-tile').textContent).toBe('Rule card');
  });

  // A ResizeObserver reports no move, so the stack also watches what is around the pile: a saved attempt loads with the
  // pile below the screen, and it then moves up with its size unchanged (`?fixture=bot-responses`).
  it('follows the dilemma pile when it moves and only an element around it resizes', () => {
    const observed = new Map<Element, () => void>();
    const original = window.ResizeObserver;
    window.ResizeObserver = class {
      constructor(private callback: () => void) {}
      observe(element: Element) {
        observed.set(element, this.callback);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    const layer = document.createElement('div');
    const group = document.createElement('div');
    group.dataset.testid = 'dilemma-pile-group';
    layer.append(group);
    document.body.append(layer);
    let top = window.innerHeight + 700;
    group.getBoundingClientRect = () => ({ top, right: window.innerWidth - 16 }) as DOMRect;
    try {
      renderOffers({ offers: [optional('A', 'a')] });
      const stack = screen.getByTestId('trigger-offers-stack');
      expect(stack.style.right).toBe('16px');
      expect(parseInt(stack.style.bottom)).toBeLessThan(0);
      top = window.innerHeight - 100;
      act(() => observed.get(layer)!());
      expect(stack.style.bottom).toBe('106px');
    } finally {
      layer.remove();
      window.ResizeObserver = original;
    }
  });

  it('renders nothing with no offer', () => {
    const { container } = renderOffers({ offers: [] });
    expect(container.innerHTML).toBe('');
  });

  it('shows Pass, the pending play and the offers of a later stage in the open view (#2006, #2057)', () => {
    const onPass = jest.fn();
    const props = { offers: [optional('Distant Exploration', 'a')], playing: ['Kirk'], onPass };
    const { rerender } = renderOffers({ ...props, waiting: 2 });
    expect(screen.queryByTestId('trigger-offers-waiting')).toBeNull();
    fireEvent.click(screen.getByTestId('trigger-offers-open'));
    expect(screen.getByTestId('trigger-offers-waiting').textContent).toBe('2 more responses after these');
    expect(screen.getByTestId('trigger-offers-playing').textContent).toBe('Playing Kirk');
    expect(screen.queryByTestId('trigger-offers-pass')).toBeNull();
    rerender(<TriggerOffers {...props} passable hidden={false} escapeActive onUse={jest.fn()} onSkip={jest.fn()} />);
    expect(screen.queryByTestId('trigger-offers-waiting')).toBeNull();
    fireEvent.click(screen.getByTestId('trigger-offers-pass'));
    expect(onPass).toHaveBeenCalledTimes(1);
  });
});
