// The data half of the start of an attempt (#3298, batch 5 of #3184): the shapes and the specs of the four kinds of steps
// 1.b, 2.a, 2.c and 2.e of an attempt (Glossary › attempting missions, p. 16). The game half, the reader of the log and
// the windows of steps 2.a and 2.c, is `src/app/decks/practice/game/events/attemptStart.ts`. A new filter changes this
// file and the card definition that uses it; a new fact on an event changes this file's shape and the game half's reader.
//
// - `attemptStarted`: the mission slot, the ship at a space mission, the attempting personnel; `bot` in a bot game;
// - `aboutToDrawDilemmas`: step 2.a of an attempt (#2151), "When . . . about to draw dilemmas", after the start and
//   before any dilemma is drawn for it: the slot, the ship, the attempting personnel, the attempt's draw and spend as
//   they stand now, and `bot` in a bot game. No entry gives it: the window is derived from the table
//   (`aboutToDrawEventOf`), and a 2.a response's `changeDraw` or `changeSpend` changes the numbers the draw then uses;
// - `dilemmasDrawn`: step 2.c, dilemmas drawn for an attempt: the bot's draw at Start (`bot`), or, in a solo game
//   (#2657), the player's whole draw in the choice, once it is done and before 2.d forms the stack, with the slot and
//   the dilemmas drawn. No entry gives the solo one: the window is derived from the table (`drawnDilemmasEventOf`);
// - `dilemmasChosen`: step 2.e of an attempt (#2176), "When . . . (choose/chosen) dilemmas", once 2.d formed the stack
//   and "places the rest face up on the bottom of the dilemma pile" (Rulebook v4, Glossary › attempting missions,
//   p. 16): the slot, the chosen dilemmas (the stack) and the unchosen ones, found by the instance ids the entry
//   recorded wherever they are now, and `bot` in a bot game. A solo game's move to facing gives it, and a bot's Start.
//
// The rows are in the card definitions (`src/lib/cards/`).

import type { GameEventCard, GameEventOf } from '../model';
import type { EventSpec } from './contract';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface AttemptStartEventBodyOf {
  attemptStarted: { kind: 'attemptStarted'; missionIndex: number; shipId?: string; personnel: string[]; bot?: true };
  aboutToDrawDilemmas: {
    kind: 'aboutToDrawDilemmas';
    missionIndex: number;
    shipId?: string;
    personnel: GameEventCard[];
    draw: number;
    spend: number;
    bot?: true;
  };
  dilemmasDrawn: { kind: 'dilemmasDrawn'; count: number; bot?: true; missionIndex?: number; dilemmas?: GameEventCard[] };
  dilemmasChosen: { kind: 'dilemmasChosen'; missionIndex: number; chosen: GameEventCard[]; unchosen: GameEventCard[]; bot?: true };
}

type AttemptStartKind = keyof AttemptStartEventBodyOf;

const personnel = (e: { personnel: GameEventCard[] }): GameEventCard[] => e.personnel;
const atMission = (e: { missionIndex: number }): number => e.missionIndex;

/** Their specs: the steps 1.b, 2.a, 2.c and 2.e, the personnel about to have dilemmas drawn against them (#2151), and the mission. */
export const attemptStartSpecs: { [K in AttemptStartKind]: EventSpec<GameEventOf<K>> } = {
  attemptStarted: { step: 'attempt.begins', subjects: () => [], missionIndex: atMission },
  aboutToDrawDilemmas: { step: 'attempt.aboutToDrawDilemmas', subjects: personnel, missionIndex: atMission },
  // Its `missionIndex` is not the event's mission: `eventMissionIndex` has never given it (#3184, open question 3).
  dilemmasDrawn: { step: 'attempt.drawnDilemmas', subjects: () => [] },
  dilemmasChosen: { step: 'attempt.chosenDilemmas', subjects: () => [], missionIndex: atMission },
};
