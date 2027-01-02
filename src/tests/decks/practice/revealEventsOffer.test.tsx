import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { RevealEventsOffer } from '../../../app/decks/practice/TriggerOffers';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';

// Issue #3309: the revealed dilemma's own reveal offer, the events of the core to destroy. It opens by itself, dimmed,
// since the Resolve waits on it; Destroy sends the picked events, and Skip none.

const card = (id: string, name: string) => ({ id, face: 'up', card: { name, imagefile: 'img', type: 'event' } }) as unknown as CardInstance;
const dilemma = card('card-d', 'Revealed Dilemma');
const events = [card('card-1', 'Event One'), card('card-2', 'Event Two')];

const renderOffer = (onDestroy = jest.fn()) =>
  render(<RevealEventsOffer dilemma={dilemma} events={events} hidden={false} escapeActive onDestroy={onDestroy} />);

describe('RevealEventsOffer (#3309)', () => {
  it('opens by itself with the event images and no name beside them, and Destroy waits for a pick', () => {
    renderOffer();
    expect(screen.getByTestId('reveal-offer')).toBeInTheDocument();
    const options = screen.getAllByTestId('reveal-offer-event');
    expect(options.map((o) => o.getAttribute('data-card-id'))).toEqual(['card-1', 'card-2']);
    expect(options[0].textContent).toBe('');
    expect(screen.getByTestId('reveal-offer-destroy')).toBeDisabled();
  });

  it('destroys the picked events, in the order picked', () => {
    const onDestroy = jest.fn();
    renderOffer(onDestroy);
    const [one, two] = screen.getAllByTestId('reveal-offer-event');
    fireEvent.click(two);
    fireEvent.click(one);
    expect(two).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByTestId('reveal-offer-destroy'));
    expect(onDestroy).toHaveBeenCalledWith(['card-2', 'card-1']);
  });

  it('skips with no event, and a close leaves the stack to open it again', () => {
    const onDestroy = jest.fn();
    renderOffer(onDestroy);
    fireEvent.click(screen.getByTestId('reveal-offer-backdrop'));
    expect(screen.queryByTestId('reveal-offer')).toBeNull();
    fireEvent.click(screen.getByTestId('reveal-offer-open'));
    fireEvent.click(screen.getByTestId('reveal-offer-skip'));
    expect(onDestroy).toHaveBeenCalledWith([]);
  });
});
