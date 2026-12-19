import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import CardImage from '../../components/CardImage';
import { CARD_BACK_URL, CARD_MISSING_URL } from '../../app/decks/practice/offlineCache';

// #2298: a card image that does not load shows a text placeholder, and tries again online.
const personnel = {
  name: 'invented officer',
  originalName: 'Invented Officer',
  originalTitle: 'Invented Officer',
  originalSubtitle: '',
  type: 'personnel',
  cost: '3',
  unique: 'y',
  skills: 'diplomacy 2 science',
  gametext: 'when you play this personnel, draw a card.',
  integrity: '6',
  cunning: '5',
  strength: '4',
};
const mission = {
  name: 'invented mission',
  originalName: 'Invented Mission',
  type: 'mission',
  cost: '0',
  span: '3',
  skills: 'diplomacy, cunning>30',
};

describe('CardImage (#2298)', () => {
  it('draws the image until it fails', () => {
    render(<CardImage row={personnel} src="/cardimages/x.jpg" alt="Invented Officer" />);
    expect(screen.getByAltText('Invented Officer').tagName).toBe('IMG');
    expect(screen.queryByTestId('card-placeholder')).toBeNull();
  });

  it('shows the name, type and cost of a card whose image fails', () => {
    render(<CardImage row={personnel} src="/cardimages/x.jpg" alt="Invented Officer" className="w-full grayscale" style={{ width: 40 }} />);
    fireEvent.error(screen.getByAltText('Invented Officer'));
    const placeholder = screen.getByTestId('card-placeholder');
    expect(placeholder).toHaveTextContent('Invented Officer');
    expect(placeholder).toHaveTextContent('personnel');
    expect(screen.getByTestId('card-placeholder-stat')).toHaveTextContent('Cost 3');
    // It keeps the image's box and classes, the stopped look among them.
    expect(placeholder).toHaveClass('w-full', 'grayscale');
    expect(placeholder.style.width).toBe('40px');
    // The small placeholder has no game text.
    expect(screen.queryByTestId('card-placeholder-gametext')).toBeNull();
    expect(screen.queryByRole('img', { name: 'Invented Officer' })).toBe(placeholder);
  });

  it('shows the span of a mission', () => {
    render(<CardImage row={mission} src="/cardimages/m.jpg" alt="Invented Mission" />);
    fireEvent.error(screen.getByAltText('Invented Mission'));
    expect(screen.getByTestId('card-placeholder-stat')).toHaveTextContent('Span 3');
  });

  it('adds the game text, skills and attributes in the large variant', () => {
    render(<CardImage large row={personnel} src="/cardimages/x.jpg" alt="Invented Officer" />);
    fireEvent.error(screen.getByAltText('Invented Officer'));
    expect(screen.getByTestId('card-placeholder-gametext')).toHaveTextContent('when you play this personnel, draw a card.');
    expect(screen.getByTestId('card-placeholder-skills')).toHaveTextContent('Skills: diplomacy 2 science');
    expect(screen.getByTestId('card-placeholder-attributes')).toHaveTextContent('Integrity 6 · Cunning 5 · Strength 4');
  });

  it('names a mission’s skills its requirements in the large variant', () => {
    render(<CardImage large row={mission} src="/cardimages/m.jpg" alt="Invented Mission" />);
    fireEvent.error(screen.getByAltText('Invented Mission'));
    expect(screen.getByTestId('card-placeholder-skills')).toHaveTextContent('Requirements: diplomacy, cunning>30');
  });

  it('draws the image again on the online event, and the placeholder when the retry fails', () => {
    render(<CardImage row={personnel} src="/cardimages/x.jpg" alt="Invented Officer" />);
    fireEvent.error(screen.getByAltText('Invented Officer'));
    expect(screen.getByTestId('card-placeholder')).toBeInTheDocument();
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByTestId('card-placeholder')).toBeNull();
    const img = screen.getByAltText('Invented Officer');
    expect(img.tagName).toBe('IMG');
    fireEvent.error(img);
    expect(screen.getByTestId('card-placeholder')).toBeInTheDocument();
  });

  it('keeps the card back of a face-down card, and no placeholder', () => {
    render(<CardImage row={null} src={CARD_BACK_URL} alt="Face-down card" />);
    const img = screen.getByAltText('Face-down card');
    expect(img).toHaveAttribute('src', CARD_BACK_URL);
    fireEvent.error(img);
    expect(screen.queryByTestId('card-placeholder')).toBeNull();
  });

  it('keeps CardMissing.jpg for a card with no image to try', () => {
    render(<CardImage row={personnel} src={CARD_MISSING_URL} alt="Invented Officer" />);
    fireEvent.error(screen.getByAltText('Invented Officer'));
    expect(screen.queryByTestId('card-placeholder')).toBeNull();
    expect(screen.getByAltText('Invented Officer')).toHaveAttribute('src', CARD_MISSING_URL);
  });
});
