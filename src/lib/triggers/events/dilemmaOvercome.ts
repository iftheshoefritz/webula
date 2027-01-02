// The data half of the overcome of a dilemma (#3301, batch 7 of #3184): the shapes and the specs of the three kinds of
// step 4 of an attempt and of a dilemma's return (Glossary › attempting missions, p. 16). The game half, the readers of
// the log, the windows of a pending overcome and of a pending return, and the cost group of a return, is
// `src/app/decks/practice/game/events/dilemmaOvercome.ts`. A new filter changes this file and the card definition that
// uses it; a new fact on an event changes this file's shape and the game half's reader.
//
// - `dilemmaOvercome`: a dilemma overcome (#2168, part A of #2087), once it is beneath the attempted mission: "4. Overcoming
//   Dilemmas a. After all dilemma actions are processed, if the Active Player has not been instructed to place it
//   somewhere, it is overcome." (Rulebook v4, Glossary › attempting missions, p. 16). The dilemma, the mission slot,
//   `how` (`OvercomeHow`), `prevented`, the card that prevented it, and, for a bot's Resolve, the personnel its ops
//   killed and stopped, by name. A dilemma placed anywhere else gives none;
// - `aboutToOvercome`: the overcome of the faced dilemma, pending (#2170, part C of #2087): "When … about to be
//   overcome" responses answer it, and one may place the dilemma elsewhere instead, so that it is not overcome. In a bot
//   game, while the next action of the dilemma's Resolve is its `overcome`; in a solo game, while the attempt faces the
//   face-up top dilemma of the stack, before the player moves it. The dilemma, the mission slot, `bot` in a bot game, and
//   `action`, the index of the overcome in the dilemma's list (0 in a solo game). No entry gives it
//   (`aboutToOvercomeEventOf`);
// - `aboutToReturn`: the return of the faced dilemma to the dilemma pile, pending (#2491): "When a dilemma is about to be
//   returned to a dilemma pile during a mission attempt in which it was faced", and a response may place it elsewhere
//   instead. Only in a bot game, while the next action of the dilemma's Resolve is its own `return`: in a solo game the
//   player moves the dilemma by hand. The dilemma, the mission slot, `action`, the index of the return in the
//   dilemma's list, and `personnel`, the unstopped personnel facing it (#2621), as `facingDilemma` lists them. No entry
//   gives it (`aboutToReturnEventOf`).
//
// The rows are in the card definitions (`src/lib/cards/`); they write their `where` inline, so this file holds no filter.

import type { GameEventCard, GameEventOf } from '../model';
import type { EventSpec } from './contract';

/**
 * How a dilemma was overcome (#2087): `faced`, after all its actions (4.a); or not faced, as "2. Execute Orders" ›
 * "Facing Dilemmas" lists (p. 12): `noOneLeft`, "If all the personnel you have attempting a mission are killed,
 * stopped, or otherwise removed … the remaining dilemmas in your opponent's dilemma stack are overcome"; `copy`, a
 * second copy of a dilemma in the stack; `wrongType`, a dilemma of the wrong mission type; `overCost`, a dilemma whose
 * cost takes the total past what may be spent, "along with any remaining dilemmas". The table gives no `copy` or
 * `wrongType` yet: it never pulls those from a stack on its own. `exchanged` (#2170): the dilemma a "When … about to
 * be overcome" response exchanged for the faced one, The Trial Never Ended's "(The new dilemma is overcome.)".
 */
export type OvercomeHow = 'faced' | 'noOneLeft' | 'copy' | 'wrongType' | 'overCost' | 'exchanged';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface DilemmaOvercomeEventBodyOf {
  dilemmaOvercome: {
    kind: 'dilemmaOvercome';
    dilemma: GameEventCard;
    missionIndex: number;
    how: OvercomeHow;
    prevented?: string;
    killed?: string[];
    stopped?: string[];
  };
  aboutToOvercome: { kind: 'aboutToOvercome'; dilemma: GameEventCard; missionIndex: number; action: number; bot?: true };
  aboutToReturn: { kind: 'aboutToReturn'; dilemma: GameEventCard; missionIndex: number; action: number; personnel: GameEventCard[] };
}

type DilemmaOvercomeKind = keyof DilemmaOvercomeEventBodyOf;

const dilemma = (e: { dilemma: GameEventCard }): GameEventCard[] => [e.dilemma];
const atMission = (e: { missionIndex: number }): number => e.missionIndex;

/** Their specs: the steps 4.a, about to overcome and about to return, the dilemma, and the mission. */
export const dilemmaOvercomeSpecs: { [K in DilemmaOvercomeKind]: EventSpec<GameEventOf<K>> } = {
  aboutToOvercome: { step: 'dilemma.aboutToOvercome', subjects: dilemma, missionIndex: atMission },
  aboutToReturn: { step: 'dilemma.aboutToReturn', subjects: dilemma, missionIndex: atMission },
  dilemmaOvercome: { step: 'dilemma.overcome', subjects: dilemma, missionIndex: atMission },
};
