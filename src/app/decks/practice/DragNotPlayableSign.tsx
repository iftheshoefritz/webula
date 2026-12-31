import type { HandPlayable } from './handPlayable';

// Whether the drag of these cards shows `DragNotPlayableSign` (#3235): some card of the drag is a hand card that
// `handPlayableOf` marks not playable now. A card with no entry (a table card, a pile top) counts for nothing, so a
// multi-select drag shows the sign when any hand card of the group cannot be played.
export function dragNotPlayable(ids: readonly string[], handPlayable: ReadonlyMap<string, HandPlayable>): boolean {
  return ids.some((id) => handPlayable.get(id)?.playable === false);
}

// The no entry sign over the centre of the drag overlay card (#3235): a red ring with a bar, half the card's width,
// semi-transparent so the card stays readable. It shows no reason: the hand card's button holds that as its `title`
// and `aria-description`. It is a warning only; the drop still lands. It has no layer, so `DragCostBadge` and
// `CountBadge` (`LAYER_COUNT_BADGE`) stay on top at their corners, and it takes no pointer.
export default function DragNotPlayableSign() {
  return (
    <span
      data-testid="drag-not-playable"
      role="img"
      aria-label="Cannot be played now"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <svg viewBox="0 0 24 24" className="w-1/2 h-auto text-red-600 opacity-80 drop-shadow" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="3" />
        <line x1="5" y1="5" x2="19" y2="19" stroke="currentColor" strokeWidth="3" />
      </svg>
    </span>
  );
}
