'use client';

import { landedBumpClassName } from './LandedZoneContext';
import { LAYER_COUNT_BADGE } from '../../../lib/layers';

// A small circular count badge (see the parent design in issue #130), shared by every table
// element that shows a count on its top-right corner: the hands, the dilemmas under a mission
// (#996), and the drag overlay's group count. The draw deck, the dilemma pile and the discard
// pile show none (#1937): a real player cannot see how many cards a pile holds. The caller positions it
// (each needs a `relative` ancestor of its own size) and skips rendering it entirely when there is nothing to count.
//
// Issue #663: the closed hand (`CardHand.tsx`) stacks its cards with a rising `zIndex` (up to
// the hand's card count, which has no upper bound), and renders this badge after those cards.
// Without its own `z-index`, the badge's default stacking order loses to the last card once the
// hand holds more than one, so part of the badge sits behind the top card. A `z-index` far above
// any hand size keeps the badge above every card, in any caller's stacking context; the other
// three callers have no competing sibling `z-index`, so they render unchanged.
//
// Issue #716: that `z-index` also has to stay below the overlays that can sit on top of a badge's
// element: the card preview (`z-[200]` in `CardPreview.tsx`) and the card list panel
// (`z-[150]` in `CardListPanel.tsx`). `z-[140]` is comfortably above any hand's card count and
// comfortably below both overlays.
//
// Issue #750: an open hand's backdrop (`z-[145]`) and card fan (`z-[146]`) also sit above this
// badge — both are portalled into the same stacking context as every pile's badge, so without a
// higher z-index of their own a badge belonging to a pile, or to the other hand, would draw on
// top of them (`CardHand.tsx`).
//
// Issue #778: `landedNonce` bumps the count when its pile has just received a dropped card
// (`LandedZoneContext.tsx`). It is opt-in, so the drag overlay's group count never animates. The
// nonce keys the count, so a second drop restarts the bump.
export default function CountBadge({ count, landedNonce = null }: { count: number; landedNonce?: number | null }) {
  return (
    <span
      className={`absolute -top-2 -right-2 ${LAYER_COUNT_BADGE} bg-accent text-white text-3xs font-bold rounded-full w-6 h-6 flex items-center justify-center shadow`}
    >
      <span key={landedNonce ?? undefined} className={landedBumpClassName(landedNonce)}>
        {count}
      </span>
    </span>
  );
}
