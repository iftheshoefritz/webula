// #3235: the drag of a hand card that cannot be played now shows a no entry sign, not the reason.
import React from 'react';
import { render, screen } from '@testing-library/react';
import DragNotPlayableSign, { dragNotPlayable } from '../../../app/decks/practice/DragNotPlayableSign';
import type { HandPlayable } from '../../../app/decks/practice/handPlayable';

const handPlayable = new Map<string, HandPlayable>([
  ['ok1', { playable: true }],
  ['ok2', { playable: true }],
  ['no', { playable: false, reason: 'Orders only' }],
]);

describe('dragNotPlayable (#3235)', () => {
  it('is true for a hand card that cannot be played now', () => {
    expect(dragNotPlayable(['no'], handPlayable)).toBe(true);
  });

  it('is false for a playable hand card', () => {
    expect(dragNotPlayable(['ok1'], handPlayable)).toBe(false);
  });

  it('is false for a card that is not in the hand', () => {
    expect(dragNotPlayable(['table-card'], handPlayable)).toBe(false);
  });

  it('is true for a group when any of its hand cards cannot be played', () => {
    expect(dragNotPlayable(['ok1', 'no'], handPlayable)).toBe(true);
    expect(dragNotPlayable(['ok1', 'ok2', 'table-card'], handPlayable)).toBe(false);
  });
});

describe('DragNotPlayableSign (#3235)', () => {
  it('shows the sign and no reason text', () => {
    render(<DragNotPlayableSign />);
    const sign = screen.getByTestId('drag-not-playable');
    expect(sign).toHaveAccessibleName('Cannot be played now');
    expect(sign.querySelector('svg')).not.toBeNull();
    expect(sign.textContent).toBe('');
    // It sits under the pointer, and the badges (`LAYER_COUNT_BADGE`) stay above it.
    expect(sign.className).toContain('pointer-events-none');
    expect(sign.className).not.toMatch(/\bz-/);
  });
});
