'use client';

// Whether each card of the hand can be played now (#2998, `handPlayableOf` in `handPlayable.ts`), by instance id.
// `PracticeTable` provides it, the hand marks each playable card with a shimmer (`HandPlayableRing`, #3234), a `CardListPanel` marks a card
// placed on a core card that plays as if from the hand (#2517), the drag overlay shows a no entry sign on a card that is
// not (`DragNotPlayableSign`, #3235), and the open hand's card button gives its reason as `title` and `aria-description`.

import { createContext, useContext } from 'react';
import type { HandPlayable } from './handPlayable';

const HandPlayableContext = createContext<ReadonlyMap<string, HandPlayable>>(new Map());

export const HandPlayableProvider = HandPlayableContext.Provider;

export function useHandPlayable(id: string): HandPlayable | undefined {
  return useContext(HandPlayableContext).get(id);
}

// The shimmer over a playable card (#3234), in the `playable` colour: not the green of a selected card nor of the
// transient `LandedRing`, and not the amber of an available ability. A steady thin ring, a soft glow that pulses and
// a faint light band that travels around the edge, so the card looks active. Only the `opacity` of the glow and the
// `transform` of the band animate, over `--playable-shimmer-duration` (`globals.css`); under reduced motion the band
// hides and the glow stays still. `subtle` is the lower strength of the small cards of the closed hand. `shown` is
// the caller's own condition, such as no selection; the open hand's card is not in a choice of the hand.
export function HandPlayableRing({ id, subtle = false, shown = true }: { id: string; subtle?: boolean; shown?: boolean }) {
  const playable = !!useHandPlayable(id)?.playable;
  if (!playable || !shown) return null;
  // A phase from the card's id, not its place in the fan, so cards side by side are out of step and a card does not
  // jump when another leaves the hand. The open hand mounts its own rings, so its cycle starts when the hand opens.
  const animationDelay = `calc(var(--playable-shimmer-duration) * -${playableShimmerPhase(id).toFixed(3)})`;
  return (
    <span
      aria-hidden="true"
      data-testid="hand-playable-ring"
      data-playable={id}
      data-subtle={subtle || undefined}
      className={`pointer-events-none absolute inset-0 rounded-md ${subtle ? 'ring-1' : 'ring-2'} ring-playable`}
    >
      <span data-testid="hand-playable-glow" className={`absolute inset-0 rounded-[inherit] ${subtle ? 'opacity-60' : ''}`}>
        <span
          className={`absolute inset-0 rounded-[inherit] ${subtle ? 'shadow-[0_0_6px_1px_var(--color-playable)]' : 'shadow-[0_0_12px_3px_var(--color-playable)]'} motion-safe:animate-playable-glow motion-reduce:opacity-60`}
          style={{ animationDelay }}
        />
      </span>
      <span
        data-testid="hand-playable-band"
        className={`absolute inset-0 overflow-hidden rounded-[inherit] motion-reduce:hidden ${subtle ? 'p-px opacity-50' : 'p-0.5 opacity-80'}`}
        style={PLAYABLE_BAND_MASK}
      >
        <span
          className="absolute left-1/2 top-1/2 aspect-square w-[200%] bg-[conic-gradient(transparent_0deg_270deg,color-mix(in_srgb,var(--color-playable),white_60%)_330deg,transparent_360deg)] motion-safe:animate-playable-band"
          style={{ animationDelay }}
        />
      </span>
    </span>
  );
}

// Keeps only the band's padding, a thin line along the card's edge, so the turning gradient lights the edge alone.
const PLAYABLE_BAND_MASK = {
  mask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
} as const;

// A stable fraction in [0, 1) of the shimmer's cycle for a card id. FNV-1a, then a final mix (MurmurHash3's), so ids
// that differ only in their last digit, as `card-7` and `card-8` do, still land far apart.
export function playableShimmerPhase(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 2 ** 32;
}
