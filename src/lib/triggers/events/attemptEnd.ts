// The data half of the end of an attempt (#3298, batch 5 of #3184): the shapes and the specs of the three kinds of steps
// 5.b and 5.c of an attempt (Glossary › attempting missions, p. 16). The game half, the reader of the log, the windows of
// step 5.b and of the pending fail, and the personnel a random cost rolls among, is
// `src/app/decks/practice/game/events/attemptEnd.ts`. A new filter changes this file and the card definition that uses
// it; a new fact on an event changes this file's shape and the game half's reader.
//
// - `checkingRequirements`: step 5.b of the attempt in progress (#2672), "b. "(When/While) . . . checking . . . mission
//   requirements" triggers process and may be used until the end of the mission attempt." (Rulebook v4, Glossary ›
//   attempting missions, p. 16): the stack of an attempt in `'face'` is empty, the attempt is not failing, its mission
//   is not completed and some attempting personnel is unstopped. The slot, the ship at a space mission, the unstopped
//   attempting personnel, its subjects, and `skills`, the skills the mission's requirements name as the cards in play
//   and the subtractions of this attempt leave them. No entry gives it (`checkingRequirementsEventOf`);
// - `aboutToFail`: the fail of the attempt in progress and its stop, pending (#2196), while the attempt is failing
//   (`Attempt.failing`): the slot, `cards`, the personnel the stop of 5.c would stop, less those a prevent took out ("he
//   is not stopped"), and `involved`, every unstopped personnel of the attempting row. The "When … about to fail a
//   mission attempt" responses answer it, before the stop, and no `stopped` subscriber hears it. No entry gives it
//   (`aboutToFailEventOf`);
// - `attemptFailed`: an attempt ended with its mission not completed (#2195), 5.c: "If he or she cannot, all of the
//   personnel involved are stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt
//   fails" triggers process." (Rulebook v4, Glossary › attempting missions, p. 16). The slot and the personnel
//   involved, found by the instance ids the entry recorded wherever they are now. They are its subjects, so a `self`
//   row reads "involving this personnel". A `stopped` (not by a dilemma) of the 5.c stop follows it.
//
// The rows are in the card definitions (`src/lib/cards/`).

import type { GameEventCard, GameEventOf } from '../model';
import type { EventSpec } from './contract';

/** The shapes of the family, the rows of `EventBodyOf` (`index.ts`). */
export interface AttemptEndEventBodyOf {
  checkingRequirements: {
    kind: 'checkingRequirements';
    missionIndex: number;
    shipId?: string;
    personnel: GameEventCard[];
    skills: string[];
  };
  aboutToFail: { kind: 'aboutToFail'; missionIndex: number; cards: GameEventCard[]; involved: GameEventCard[] };
  // `began` (#2643) and `stoppedDuring` (#2671): as the completion's. A fail's are read after the stop of 5.c, so they
  // hold the personnel it stopped.
  attemptFailed: { kind: 'attemptFailed'; missionIndex: number; involved: GameEventCard[]; began?: number; stoppedDuring?: string[] };
}

type AttemptEndKind = keyof AttemptEndEventBodyOf;

const atMission = (e: { missionIndex: number }): number => e.missionIndex;

/** Their specs: the steps 5.b, about to fail and 5.c, the personnel checking or involved, and the mission. */
export const attemptEndSpecs: { [K in AttemptEndKind]: EventSpec<GameEventOf<K>> } = {
  checkingRequirements: { step: 'attempt.checkingRequirements', subjects: (e) => e.personnel, missionIndex: atMission },
  aboutToFail: { step: 'attempt.aboutToFail', subjects: (e) => e.cards, missionIndex: atMission },
  attemptFailed: { step: 'attempt.failed', subjects: (e) => e.involved, missionIndex: atMission },
};
