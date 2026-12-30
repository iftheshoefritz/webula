'use client';

import { LAYER_COUNT_BADGE } from '../../../lib/layers';
import type { CostSource } from '../../../lib/costModels/model';
import type { TurnCounters } from './game/record/facts';

// The expected cost of the drop where the pointer is (#1839), on the drag overlay card's top-left corner: the
// corner opposite `CountBadge`, so a group's count stays readable, and away from the card's centre, which
// `centerOnPointer` puts under a finger. It is part of the overlay, so it hides no zone highlight. The number is
// the cost the charge chip then shows; a cost with a choice shows the cost before the choice, as the chip first
// does. Past the turn's counter limit it adds "over by", in the amber of `TurnCounterButton`, which marks the same
// fact. The sources of the cost go in its label and title only, to keep the badge small at 667×375.
export default function DragCostBadge({ cost, sources, counters }: { cost: number; sources: CostSource[]; counters: TurnCounters }) {
  const overBy = counters.spent + cost - counters.limit;
  const over = overBy > 0;
  const why = sources.map((s) => `${s.title}: ${s.reason}`).join('; ');
  const text = `Cost ${cost}${over ? `, over the limit by ${overBy}` : ''}${why ? ` (${why})` : ''}`;
  return (
    <span
      data-testid="drag-cost-badge"
      data-over={over ? 'true' : undefined}
      aria-label={text}
      title={text}
      className={`absolute -top-2 -left-2 ${LAYER_COUNT_BADGE} flex h-6 min-w-6 items-center justify-center whitespace-nowrap rounded-full bg-bg-raised px-1.5 text-3xs font-bold tabular-nums shadow ${over ? 'text-amber-300' : 'text-text-primary'}`}
    >
      {over ? `${cost} · over by ${overBy}` : cost}
    </span>
  );
}
