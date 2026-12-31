import React from 'react';
import { render, screen } from '@testing-library/react';
import { HandPlayableProvider, HandPlayableRing, playableShimmerPhase } from '../../../app/decks/practice/HandPlayableContext';

const ring = (id: string, props: { subtle?: boolean; shown?: boolean } = {}) => (
  <HandPlayableProvider
    value={
      new Map([
        ['a', { playable: true as const }],
        ['b', { playable: true as const }],
        ['c', { playable: false as const, reason: 'Orders only' }],
      ])
    }
  >
    <HandPlayableRing id={id} {...props} />
  </HandPlayableProvider>
);

const delays = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[style]')].map((el) => el.style.animationDelay).filter(Boolean);

// #3234: the playable highlight shimmers, as a glow that pulses and a band that turns, and holds still under reduced
// motion; jsdom runs no animation, so the classes stand for it.
describe('HandPlayableRing', () => {
  it('animates the glow and the band only where motion is allowed', () => {
    render(ring('a'));
    const glow = screen.getByTestId('hand-playable-glow').firstElementChild as HTMLElement;
    expect(glow.className).toMatch(/motion-safe:animate-playable-glow/);
    expect(glow.className).toMatch(/motion-reduce:opacity-60/);
    const band = screen.getByTestId('hand-playable-band');
    expect(band.className).toMatch(/motion-reduce:hidden/);
    expect((band.firstElementChild as HTMLElement).className).toMatch(/motion-safe:animate-playable-band/);
    expect(screen.getByTestId('hand-playable-ring').className).toMatch(/ring-playable/);
  });

  it('draws nothing for a card that cannot be played, or when the caller hides it', () => {
    const { container, rerender } = render(ring('c'));
    expect(container).toBeEmptyDOMElement();
    rerender(ring('a', { shown: false }));
    expect(container).toBeEmptyDOMElement();
  });

  it('offsets two cards from each other, and keeps a card in its phase across renders', () => {
    expect(playableShimmerPhase('a')).not.toBe(playableShimmerPhase('b'));
    // Ids one apart, as the cards of a dealt hand are, are not nearly in step.
    for (let n = 0; n < 20; n++) {
      const gap = Math.abs(playableShimmerPhase(`card-${n}`) - playableShimmerPhase(`card-${n + 1}`));
      expect(Math.min(gap, 1 - gap)).toBeGreaterThan(0.02);
    }
    const first = render(ring('a'));
    const firstDelays = delays(first.container);
    first.rerender(ring('a'));
    expect(delays(first.container)).toEqual(firstDelays);
    expect(firstDelays[0]).toContain('--playable-shimmer-duration');
    first.unmount();
    const other = render(ring('b'));
    expect(delays(other.container)).not.toEqual(firstDelays);
  });

  it('is softer when subtle', () => {
    render(ring('a', { subtle: true }));
    expect(screen.getByTestId('hand-playable-ring')).toHaveAttribute('data-subtle', 'true');
    expect(screen.getByTestId('hand-playable-glow').className).toMatch(/opacity-60/);
  });
});
