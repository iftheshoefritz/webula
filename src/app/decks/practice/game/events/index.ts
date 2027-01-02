// The registry of the game halves of the event kinds (#3257, #3184). Each kind has its data half in
// `src/lib/triggers/events/` and its game half in this folder, with one entry in each registry. `entryEvents` of
// `gameEvents.ts` asks every entry here for its events of a log entry and joins them, in this order; `triggerCostGroupOf`
// asks the entry of an event's kind for its cost group.
//
// The registry is built only inside a function, never at the top level: the modules import the game (`tableReducer.ts`,
// `attempt.ts`), which loads the loop of `gameEvents.ts` and this file in a cycle, so a read at load time could run
// before a half is initialised.

import type { GameEventKind, GameEventOf } from '../../../../../lib/triggers/model';
import type { GameEventModule } from './shared';
import { attemptEndModule } from './attemptEnd';
import { attemptStartModule } from './attemptStart';
import { cardVerbsModule } from './cardVerbs';
import { combatModule } from './combat';
import { dilemmaFacingModule } from './dilemmaFacing';
import { dilemmaOvercomeModule } from './dilemmaOvercome';
import { dilemmaRevealedModule } from './dilemmaRevealed';
import { drawModule } from './draw';
import { missionCompletedModule } from './missionCompleted';
import { personnelRemovedModule } from './personnelRemoved';
import { playModule } from './play';
import { shipMovedModule } from './shipMoved';
import { turnModule } from './turn';

export type { EntryEventsContext, GameEventModule } from './shared';

type MovedModules = { [K in GameEventKind]?: GameEventModule<GameEventOf<K>> };

/**
 * The entries, in the order their events join. The loop reads an entry in three parts, each in this order: every
 * module's `beforeRecords` (a cost's or an instead's stops, kills and removal), then the events of the entry's effect
 * records (every module's `fromRecord`, one record after the other), then every module's `fromEntry`.
 *
 * The timing reads the step of an entry's last event (`stepOfEvents`), so the order of `fromEntry` keeps each entry's
 * step:
 * - The completion of a mission comes first, before the kills of the completion (Ba'ku Planet, `personnelRemoved`).
 * - The facing and the reveal of a dilemma come before the overcomes: a Resolve and its parts, then its overcomes; a
 *   reveal before the stops of its placed dilemmas' hooks.
 * - The overcomes come after an exchange's records and before the kills of its placed dilemma, and before the fail of
 *   the attempt (Attempt done); the start of an attempt comes before the turn's events of an attempt begun in play and
 *   draw.
 * - The stops and kills follow the reveal and the completion, so the step of the entry stays theirs.
 * - The plays and the draws come before the turn's events, so a play or a draw that changes the segment comes first.
 *
 * An event's address in a save is its kind and its count among the events of that kind (#3260), so the order across
 * kinds moves no address. Each module is listed once: a module of several kinds would give its events twice if the list
 * were the lookup by kind.
 */
const modules = (): GameEventModule[] =>
  [
    missionCompletedModule,
    dilemmaFacingModule,
    dilemmaRevealedModule,
    dilemmaOvercomeModule,
    attemptStartModule,
    attemptEndModule,
    personnelRemovedModule,
    playModule,
    drawModule,
    turnModule,
    shipMovedModule,
    combatModule,
    cardVerbsModule,
  ] as GameEventModule[];

/** The game half of each kind, by kind. */
const modulesByKind = (): MovedModules => ({
  turnStarted: turnModule,
  turnEnding: turnModule,
  segmentStarted: turnModule,
  segmentEnded: turnModule,
  shipMoved: shipMovedModule,
  combatBegan: combatModule,
  inCombat: combatModule,
  combatResult: combatModule,
  combatEnded: combatModule,
  engagementBegan: combatModule,
  engagementResult: combatModule,
  engagementEnded: combatModule,
  played: playModule,
  aboutToPlay: playModule,
  drew: drawModule,
  aboutToDrawCard: drawModule,
  exchanged: cardVerbsModule,
  placed: cardVerbsModule,
  taken: cardVerbsModule,
  aboutToTake: cardVerbsModule,
  cardsExamined: cardVerbsModule,
  cardsRevealed: cardVerbsModule,
  destroyed: cardVerbsModule,
  discarded: cardVerbsModule,
  returned: cardVerbsModule,
  removedFromGame: cardVerbsModule,
  damageRemoved: cardVerbsModule,
  downloaded: cardVerbsModule,
  shuffled: cardVerbsModule,
  skillGained: cardVerbsModule,
  attemptStarted: attemptStartModule,
  aboutToDrawDilemmas: attemptStartModule,
  dilemmasDrawn: attemptStartModule,
  dilemmasChosen: attemptStartModule,
  missionCompleted: missionCompletedModule,
  checkingRequirements: attemptEndModule,
  aboutToFail: attemptEndModule,
  attemptFailed: attemptEndModule,
  stopped: personnelRemovedModule,
  killed: personnelRemovedModule,
  brigged: personnelRemovedModule,
  commandLost: personnelRemovedModule,
  unstopped: personnelRemovedModule,
  dilemmaOvercome: dilemmaOvercomeModule,
  aboutToOvercome: dilemmaOvercomeModule,
  aboutToReturn: dilemmaOvercomeModule,
  dilemmaRevealed: dilemmaRevealedModule,
  aboutToRevealDilemma: dilemmaRevealedModule,
  aboutToFaceDilemma: dilemmaFacingModule,
  dilemmaResolved: dilemmaFacingModule,
  facingDilemma: dilemmaFacingModule,
  aboutTo: dilemmaFacingModule,
});

/** The entries of the registry, in order. */
export const eventModules = (): GameEventModule[] => modules();

/** The game half of `kind`, or none for a name the code does not know as a kind. */
export function eventModuleOf<K extends GameEventKind>(kind: K): GameEventModule<GameEventOf<K>> | undefined {
  const all = modulesByKind();
  return Object.prototype.hasOwnProperty.call(all, kind) ? (all[kind] as GameEventModule<GameEventOf<K>>) : undefined;
}
