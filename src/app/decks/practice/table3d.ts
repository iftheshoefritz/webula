// The 3D look of the practice table, after the board of a digital card game such as MTG Arena: the
// board of missions and ships leans away from the player in perspective on a playmat, the table is
// a lit surface of felt, every card on it sits a little above it with a shadow under it, and each
// pile is as thick as it is tall (`pileDepth.ts`). The table always draws so (#1822); only the
// attempt layout keeps its bottom row flat.
//
// The tilt is a transform of an element inside the mission row's measured box (`setMissionRows`) and
// one inside the bottom row's (`setBottomRow`), never of those boxes: `useShipRows` and
// `computeTableScale` read their rects, so the sizes of the table do not change with the tilt and
// cannot feed back into it. A transformed element keeps its
// layout box. dnd-kit measures each droppable with `getBoundingClientRect`, which gives the box
// around the projected card, and the browser hit-tests the tilted cards as drawn, so a tap and a
// drop land where the player sees the card.
import type { CSSProperties } from 'react';

// How far the table leans back, in degrees, and the distance of the eye, in px. It hinges at the
// bottom edge of the bottom row, the edge nearest the player, so the bottom row barely moves and the
// missions recede.
export const BOARD_TILT_DEG = 18;
export const BOARD_PERSPECTIVE = 1200;

// The board and the bottom row are two elements, since the hands inside the same column are
// `position: fixed` and a transformed ancestor would re-anchor them. Each takes the same tilt about
// the same hinge, a point on screen, the middle of the bottom row's bottom edge: two elements turned
// by the same transform about the same point lie in one plane, so the table is one surface, and a
// layout distance between them is the same distance in that plane. `layoutLeft`/`layoutTop` are the
// element's own layout position on screen, before its transform (`layoutPosition`).
export interface Point {
  x: number;
  y: number;
}

// With a `camera`, the plane takes `perspective() translate3d() rotateX()`: the camera's dolly and
// pan sit between the eye and the tilt, so they move the tilted plane in screen space (toward the
// viewer, across, up and down), not along the plane. Every camera writes the same list of
// functions, so a CSS transition between two cameras interpolates each function, and both parts
// stay in one plane through the move. With no camera the transform is the table's of #1822.
export const planeTiltStyle = (hinge: Point, layoutLeft: number, layoutTop: number, camera?: Camera): CSSProperties => ({
  transform: camera
    ? `perspective(${BOARD_PERSPECTIVE}px) translate3d(${round(camera.x)}px, ${round(camera.y)}px, ${round(camera.z)}px) rotateX(${round(camera.tilt)}deg)`
    : `perspective(${BOARD_PERSPECTIVE}px) rotateX(${BOARD_TILT_DEG}deg)`,
  transformOrigin: `${round(hinge.x - layoutLeft)}px ${round(hinge.y - layoutTop)}px`,
});

// The camera over the table (#2246): a lean on the elbows over one mission slot (#2243). `x`, `y`
// and `z` are the translation in px, `z` toward the viewer; `tilt` is the lean of the plane in
// degrees. The camera at rest is the table of #1822.
export interface Camera {
  x: number;
  y: number;
  z: number;
  tilt: number;
}

export const REST_CAMERA: Camera = { x: 0, y: 0, z: 0, tilt: BOARD_TILT_DEG };

// The tilt when the camera leans in: the player looks down on the slot more steeply (the storyboard
// of #2243).
export const LEAN_TILT_DEG = 10;

// Where a point of the plane draws on screen, and how much it is magnified there. `point` is in
// layout coordinates, as the plane is laid out before its transform. About the hinge H, the point
// is (u, v, 0); `rotateX(θ)` takes it to (u, v cos θ, v sin θ), so a point above the hinge (v < 0)
// recedes; the camera adds (x, y, z); and `perspective(p)` divides by the depth, drawing a point at
// depth d at p / (p − d) of its size, about H.
export function projectPoint(hinge: Point, camera: Camera, point: Point): { x: number; y: number; scale: number } {
  const t = (camera.tilt * Math.PI) / 180;
  const u = point.x - hinge.x;
  const v = point.y - hinge.y;
  const scale = BOARD_PERSPECTIVE / (BOARD_PERSPECTIVE - v * Math.sin(t) - camera.z);
  return { x: hinge.x + (u + camera.x) * scale, y: hinge.y + (v * Math.cos(t) + camera.y) * scale, scale };
}

// The camera, at `tilt`, that draws the `focus` point of the plane (layout coordinates) on the
// `target` point of the screen, `magnification` times its layout size. The closed form of
// `projectPoint`: the dolly sets the focus point's depth to p − p/m, and the pan then moves it onto
// the target.
export function solveCamera(hinge: Point, focus: Point, target: Point, magnification: number, tilt: number): Camera {
  const t = (tilt * Math.PI) / 180;
  const u = focus.x - hinge.x;
  const v = focus.y - hinge.y;
  return {
    x: (target.x - hinge.x) / magnification - u,
    y: (target.y - hinge.y) / magnification - v * Math.cos(t),
    z: BOARD_PERSPECTIVE - BOARD_PERSPECTIVE / magnification - v * Math.sin(t),
    tilt,
  };
}

// The magnification of a lean that fits `width` × `height` px of the plane (layout sizes) into the
// room on screen. The height draws shortened by the tilt. No lean shrinks the table, and none passes
// `LEAN_MAX_MAGNIFICATION`.
export const LEAN_MAX_MAGNIFICATION = 3;
export function leanMagnification(
  fit: { width: number; height: number },
  room: { width: number; height: number },
  tilt = LEAN_TILT_DEG,
): number {
  if (fit.width <= 0 || fit.height <= 0 || room.width <= 0 || room.height <= 0) return 1;
  const shortened = fit.height * Math.cos((tilt * Math.PI) / 180);
  return Math.max(1, Math.min(LEAN_MAX_MAGNIFICATION, room.width / fit.width, room.height / shortened));
}

// The hinge of the tilted table: the middle of the bottom edge of the bottom row's measured box,
// inside its left padding.
export function hingeOf(hingeBox: HTMLElement): Point {
  const row = hingeBox.getBoundingClientRect();
  const padLeft = parseFloat(getComputedStyle(hingeBox).paddingLeft) || 0;
  return { x: (row.left + padLeft + row.right) / 2, y: row.bottom };
}

// An element's position on screen as laid out, which its own transform does not change: its
// offset from its offset parent, plus that parent's box. The practice table's offset parents
// (the game layer, a `relative` wrapper) take no transform.
export function layoutPosition(el: HTMLElement): Point {
  const parent = el.offsetParent as HTMLElement | null;
  const base = parent ? parent.getBoundingClientRect() : { left: 0, top: 0 };
  return { x: base.left + (parent?.clientLeft ?? 0) + el.offsetLeft, y: base.top + (parent?.clientTop ?? 0) + el.offsetTop };
}

const round = (n: number): number => Math.round(n * 100) / 100;

// An element's layout position within `ancestor`, by the chain of offset parents: a transform of
// `ancestor` changes none of it, where `getBoundingClientRect` would give the projected box.
export function layoutOffsetWithin(el: HTMLElement, ancestor: HTMLElement): Point | null {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    x += node.offsetLeft + (node !== el ? node.clientLeft : 0);
    y += node.offsetTop + (node !== el ? node.clientTop : 0);
    node = node.offsetParent as HTMLElement | null;
  }
  return node === ancestor ? { x: x + ancestor.clientLeft, y: y + ancestor.clientTop } : null;
}

// The class of the game layer that draws the lit surface and the shadows of the cards
// (`globals.css`).
export const TABLE_3D_CLASS = 'table-3d';
