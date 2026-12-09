'use client';

import { CSSProperties, HTMLAttributes } from 'react';
import CountBadge from './CountBadge';
import { cardBorderStyle } from './TableCard';

// The attempting personnel of a planet mission, face down as one pile with a count (#1493): the
// whole card back, at the size the caller gives. The flat dilemma choice draws it right of the stack
// (`AttemptLayout`), with no tap and no preview. The leaned attempt (#2248) draws it on the mission
// card (`MissionCard`), where a tap opens the away team and a hold previews the mission
// (`interaction`). The two views never mount together, so they share the test id.
export default function AttemptPersonnelPile({
  count,
  width,
  height,
  style,
  interaction,
}: {
  count: number;
  width: number;
  height: number;
  // Extra style, such as an absolute position over the mission card, which overrides `relative`.
  style?: CSSProperties;
  // The pointer handlers of the pile, such as a tap and the hold of `useCardHold`, or none.
  interaction?: HTMLAttributes<HTMLDivElement>;
}) {
  return (
    <div
      data-testid="attempt-personnel-pile"
      aria-label={`Attempting personnel, ${count} card${count === 1 ? '' : 's'}`}
      className="relative shrink-0"
      style={{ ...style, width, height }}
      {...interaction}
    >
      <img
        src="/cardimages/cardback.jpg"
        width={120}
        height={167}
        alt=""
        className="pointer-events-none block w-full h-full rounded-md shadow-lg"
        style={cardBorderStyle(width)}
      />
      <CountBadge count={count} />
    </div>
  );
}
