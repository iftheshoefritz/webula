import { useEffect, useState } from 'react';
import { MissionSlot } from './tableReducer';
import {
  Camera,
  LEAN_TILT_DEG,
  REST_CAMERA,
  layoutOffsetWithin,
  hingeOf,
  layoutPosition,
  leanMagnification,
  solveCamera,
} from './table3d';
import { ATTEMPT_GAP, ATTEMPT_STRIP_HEIGHT } from './tableScale';

// The setting "Lean in on a mission" (#2246), off by default: with it off the camera stays at rest
// and the table is the table of #1822.
export const LEAN_IN_KEY = 'practice-lean-in';

// The content column's `p-4`.
const CONTENT_PADDING = 16; // px

// The camera of the lean on mission slot `slotIndex` (#2246), or the camera at rest when `slotIndex`
// is null, the slot is out of range or empty, or the table is not laid out yet.
//
// The preset centres the slot horizontally on the game layer, and fits the slot's mission card, the
// next slot to its right (the place of the dilemma stack in #2247) and, at a space mission, the ship
// row under the card, into the room between the attempt strip (reserved now, below the top padding)
// and the top of the closed hand. A planet or headquarters mission leaves the ship row out, so it
// leans in further. Every size is a layout size, read through the offset parents
// (`layoutOffsetWithin`): a projected box of the plane would move with the camera and feed back.
// It measures again when the layout changes (`deps`) or the window resizes.
export function useLeanCamera({
  slotIndex,
  missions,
  gameLayer,
  hingeBox,
  deps,
}: {
  slotIndex: number | null;
  missions: MissionSlot[];
  gameLayer: HTMLElement | null;
  hingeBox: HTMLElement | null;
  deps: unknown[];
}): Camera {
  const [leaned, setLeaned] = useState<Camera | null>(null);
  const slot = slotIndex === null ? undefined : missions[slotIndex];
  const space = slot?.mission?.card?.missiontype === 's';
  const has = !!slot?.mission;
  const key = JSON.stringify(deps);
  useEffect(() => {
    if (slotIndex === null || !has || !gameLayer || !hingeBox) return;
    const measure = () => {
      const board = gameLayer.querySelector<HTMLElement>('[data-testid="tilted-board"]');
      const column = gameLayer.querySelector<HTMLElement>(`[data-testid="mission-column-${slotIndex}"]`);
      if (!board || !column) return;
      const next = gameLayer.querySelector<HTMLElement>(`[data-testid="mission-column-${slotIndex + 1}"]`);
      const boardPos = layoutPosition(board);
      const at = layoutOffsetWithin(column, board);
      if (!at) return;
      const card = column.firstElementChild as HTMLElement | null;
      const cardHeight = card?.offsetHeight ?? column.offsetHeight;
      const height = space ? column.offsetHeight : cardHeight;
      const nextAt = next ? layoutOffsetWithin(next, board) : null;
      // The slot and the next one; the last slot keeps room for one more slot.
      const right = nextAt && next ? nextAt.x + next.offsetWidth : at.x + 2 * column.offsetWidth + 8;
      const width = right - at.x;
      const layer = gameLayer.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(gameLayer).paddingTop) || 0;
      const top = layer.top + pad + CONTENT_PADDING + ATTEMPT_STRIP_HEIGHT + ATTEMPT_GAP;
      const fans = Array.from(gameLayer.ownerDocument.querySelectorAll<HTMLElement>('[data-testid$="-closed-fan"]'))
        .map((f) => f.getBoundingClientRect())
        .filter((r) => r.height > 0);
      const bottom = fans.length > 0 ? Math.min(...fans.map((r) => r.top)) : layer.bottom - CONTENT_PADDING;
      const room = { width: layer.width - 2 * CONTENT_PADDING, height: bottom - top };
      const magnification = leanMagnification({ width, height }, room);
      const focus = { x: boardPos.x + at.x + column.offsetWidth / 2, y: boardPos.y + at.y + height / 2 };
      const target = { x: layer.left + layer.width / 2, y: (top + bottom) / 2 };
      setLeaned(solveCamera(hingeOf(hingeBox), focus, target, magnification, LEAN_TILT_DEG));
    };
    const frame = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
    };
  }, [slotIndex, has, space, gameLayer, hingeBox, key]);
  return slotIndex !== null && has ? (leaned ?? REST_CAMERA) : REST_CAMERA;
}
