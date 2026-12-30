import { useLayoutEffect, useState } from 'react';

// The place above the dilemma pile (`dilemma-pile-group`) at the bottom right of the table, shared by the stack of
// available abilities (#3137, `TriggerOffers`) and the line of the last charge (#3139, `ChargeChip`). The stack takes a
// column of `STACK_WIDTH` at the right edge, and the charge line sits to its left whether or not the stack shows, so
// neither moves when the other comes or goes.

// The width of the ability stack's column: its front card, 44 px, and two edges of 4 px behind it.
export const STACK_WIDTH = 52; // px
// The gap between the stack or the charge line and the top of the dilemma pile group.
export const STACK_GAP = 6; // px
// The gap between the charge line and the stack's column.
export const COLUMN_GAP = 6; // px

export type Anchor = { right: number; bottom: number };

// The right and the bottom of the stack, from the rendered dilemma pile group, or null with no group (a test).
// Measured on each render, on a resize of the window, and on a resize of the group or of any element around it: a
// ResizeObserver reports no move, and the group moves with its size unchanged when the page around it settles, as when
// a saved attempt loads (`?fixture=bot-responses`).
export function useAnchorAbovePile(shown: boolean): Anchor | null {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  useLayoutEffect(() => {
    const group = shown ? document.querySelector<HTMLElement>('[data-testid="dilemma-pile-group"]') : null;
    if (!group) return;
    const measure = () => {
      const rect = group.getBoundingClientRect();
      const next = {
        right: Math.max(0, Math.round(window.innerWidth - rect.right)),
        bottom: Math.round(window.innerHeight - rect.top + STACK_GAP),
      };
      setAnchor((prev) => (prev && prev.right === next.right && prev.bottom === next.bottom ? prev : next));
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    for (let element: HTMLElement | null = group; element; element = element.parentElement) observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  });
  return anchor;
}
