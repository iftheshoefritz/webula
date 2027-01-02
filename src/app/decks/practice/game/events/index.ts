// The registry of the game halves of the event kinds (#3257, batch 1 of #3184). A kind moved into a module has its data
// half in `src/lib/triggers/events/` and its game half in this folder, with one entry in each registry. `entryEvents` of
// `gameEvents.ts` asks every entry here for its events of a log entry and joins them, in this order; `triggerCostGroupOf`
// asks the entry of an event's kind for its cost group. Every kind has moved (#3300): the temporary entry `unmoved` holds
// no kind, only the entries no module owns, and goes with the last batch (#3304).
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
import { unmovedEvents } from './unmoved';

export type { EntryEventsContext, GameEventModule } from './shared';

type MovedModules = { [K in GameEventKind]?: GameEventModule<GameEventOf<K>> };

/**
 * The entries, in the order their events join. `unmoved` is near the front, so that each kind not moved yet keeps its
 * place among the others; a moved kind's events follow. The completion of a mission (#3298) comes before it, and so
 * before the kills of the completion (Ba'ku Planet), because the timing reads the step of an entry's last event
 * (`stepOfEvents`). The facing and the reveal of a dilemma (#3299) come right after it: a Resolve and its parts before
its overcomes, and a reveal before the stops of its placed dilemmas' hooks, where they stood in it. The overcomes of a
dilemma (#3301) come next, where they stood in it: after a Resolve
 * and its parts, and after an exchange's records and before the kills of its placed dilemma. The start and the end of
 * an attempt (#3298) come next: the fail after the overcomes of Attempt done, and the start before the turn's events of an attempt begun in play
 * and draw. The stops and kills (#3297) come next: a reveal's stops follow the reveal, so the entry's step stays theirs,
 * and an effect's stops come before combat's, as `unmoved` gave them before their move. The plays and the draws (#3296)
 * come before the turn's events, as they did before their move, so a play or a draw that changes the segment still
 * comes first. An event's address in a save is its kind and its count among the events of that kind (#3260), so the
 * order across kinds moves no address. Each module is listed once: a module of several kinds (combat's seven, #3295;
 * the turn's four, #3303; the play's two and the draw's two, #3296; the card verbs' fourteen, #3302; the attempt's
 * start's four and its end's three, #3298; the five of `personnelRemoved`, #3297; the overcome's three, #3301; the reveal's two and the facing's four, #3299 and #3300) would give its events twice if the
 * list were the lookup by kind.
 */
const modules = (): GameEventModule[] =>
  [
    missionCompletedModule,
    unmovedEvents,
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
