// The data half of the draw family (#3296, batch 3 of #3184): the shapes and the specs of `drew` and `aboutToDrawCard`.
// The game half, the readers of the log, is `src/app/decks/practice/game/events/draw.ts`. A new fact on an event changes
// this file's shape and the game half's reader. No row filters a draw yet, so the family has no filter.
//
// - `drew`: cards into the hand, from the draw deck (`opening` for Draw 7), by the manual Draw or by a card's verb draw
//   (#2355, `drewEventsOf` of the game half). No row listens yet;
// - `aboutToDrawCard` (#2439): the counter draw, "You may pay one counter to draw a card." (Play and Draw Cards, p. 8),
//   held before its card moves (`TableState.heldDraw`) while a "When you spend 1 counter to draw a card" row listens: the
//   held `draw` entry gives it in place of `drew`. A free draw (Draw 7, a card's verb draw) gives none. Not
//   `aboutToDrawDilemmas`.

import type { GameEventOf } from '../model';
import type { EventSpec } from './contract';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface DrawEventBodyOf {
  drew: { kind: 'drew'; count: number; opening?: true };
  aboutToDrawCard: { kind: 'aboutToDrawCard'; count: number };
}

type DrawKind = keyof DrawEventBodyOf;

/** Their specs: the steps of a draw and of the counter draw before it; no subject and no mission. */
export const drawSpecs: { [K in DrawKind]: EventSpec<GameEventOf<K>> } = {
  aboutToDrawCard: { step: 'cards.aboutToDraw', subjects: () => [] },
  drew: { step: 'cards.drawn', subjects: () => [] },
};
