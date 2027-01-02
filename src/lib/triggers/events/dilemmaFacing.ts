// The data half of the facing of a dilemma (#3299, batch 6a of #3184): the shapes and the specs of `aboutToFaceDilemma`,
// `facingDilemma` and `dilemmaResolved`. The game half, the readers of the log, the windows of 3.g and of a moment of the
// facing, and the parts of a Resolve (`partEvents`), is `src/app/decks/practice/game/events/dilemmaFacing.ts`. A new
// filter changes this file and the card definition that uses it; a new fact on an event changes this file's shape and
// the game half's reader.
//
// - `aboutToFaceDilemma`: step 3.g of a bot attempt (#2185), "When . . . about to face . . . dilemma", after the cost
//   check of 3.f and before the first action of the revealed dilemma: the dilemma, the slot, the ship at a space
//   mission, the unstopped attempting personnel about to face it, and `faced`, its place among the dilemmas the attempt
//   faces (1 for the first; a dilemma prevented, returned or overcome unfaced does not count). No entry gives it: the
//   window is derived from the table (`aboutToFaceEventOf`), and its offers stand at the flip that revealed the dilemma.
//   `dilemmaType` is the dilemma's `dilemmatype`, lowercased ("d" for a dual dilemma), and `underUnfaced` the dilemmas
//   beneath the attempted mission that no attempt faced this turn, each with its type (#2187, Telle Macet's Aide);
// - `dilemmaResolved`: the bot's Resolve of a revealed dilemma;
// - `facingDilemma`: a moment of the facing of a revealed dilemma, between two of its actions in a bot's stepped
//   Resolve (#2075): the dilemma, the mission slot and the unstopped personnel facing it, the "When … facing a
//   dilemma" responses' moment ("2. Execute Orders" › "Facing Dilemmas", p. 11: "only before or after any of these
//   actions, not in the middle of one").
//
// The rows are in the card definitions (`src/lib/cards/`); they write their `where` inline, so this file holds no filter.

import type { GameEventCard, GameEventOf } from '../model';
import type { EventSpec } from './contract';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface DilemmaFacingEventBodyOf {
  aboutToFaceDilemma: {
    kind: 'aboutToFaceDilemma';
    dilemma: GameEventCard;
    missionIndex: number;
    shipId?: string;
    personnel: GameEventCard[];
    faced: number;
    bot: true;
    dilemmaType?: string;
    underUnfaced?: (GameEventCard & { dilemmaType: string })[];
  };
  dilemmaResolved: { kind: 'dilemmaResolved'; dilemma: GameEventCard };
  facingDilemma: { kind: 'facingDilemma'; dilemma: GameEventCard; missionIndex: number; personnel: GameEventCard[] };
}

type DilemmaFacingKind = keyof DilemmaFacingEventBodyOf;

const personnel = (e: { personnel: GameEventCard[] }): GameEventCard[] => e.personnel;
const atMission = (e: { missionIndex: number }): number => e.missionIndex;

/** Their specs: the steps 3.g, 3.i and a dilemma's action, the personnel facing it or the dilemma, and the mission. */
export const dilemmaFacingSpecs: { [K in DilemmaFacingKind]: EventSpec<GameEventOf<K>> } = {
  aboutToFaceDilemma: { step: 'dilemma.aboutToFace', subjects: personnel, missionIndex: atMission },
  dilemmaResolved: { step: 'dilemma.resolved', subjects: (e) => [e.dilemma] },
  facingDilemma: { step: 'dilemma.action', subjects: personnel, missionIndex: atMission },
};
