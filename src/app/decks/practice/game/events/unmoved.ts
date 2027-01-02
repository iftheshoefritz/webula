// The temporary entry of the registry of the game halves of the event kinds (#3257, #3184's Decision, point 4): every
// event kind not moved into a module yet, read as before the modules. Its `fromEntry` gives the events of the entry
// itself (the `switch` that was `entryEvents`); the turn events of the entry are the turn module's (#3303), its plays
// the play module's and its draws the draw module's (#3296), the card verbs' are theirs (#3302), the start of an
// attempt, the completion of a mission and the fail of an attempt are in their modules (#3298), the stops, kills
// and unstops are the `personnelRemoved` module's (#3297), and the overcomes of a dilemma and their windows are the
// `dilemmaOvercome` module's (#3301). Two exceptions keep their events before the effect's
// records until batch 10 (#3304) moves them: the call of `insteadRemoved` in `triggerUsed`, and the calls of the cost
// and instead builders of `personnelRemoved` in `orderUsed` and `triggerUsed`. The effect's records are read through
// `recordEvents`, every module's `fromRecord`; this entry has none. A reader that gives several kinds stays whole here
// until its last kind moves.
//
// Each batch of #3184 moves its families out of this file, and the last one deletes it. It is the one module of this
// folder that imports the readers of `gameEvents.ts` (`eventBoundary.test.ts` names it): they load in a cycle with the
// registry, so each field calls them inside its body and none binds a reader at load.

import type { GameEvent } from '../../../../../lib/triggers/model';
import { costRecordStopped, moveEffects, type RecordEntry } from '../record/entries';
import type { TableState } from '../../tableReducer';
import { resolvedEvents, revealedEvent } from '../../gameEvents';
import { insteadRemoved } from './cardVerbs';
import { costKills, insteadKilled, insteadStopped } from './personnelRemoved';
import { names, stoppedByPlayer, type EntryEventsContext, type GameEventModule } from './shared';

// The events of the entry itself.
function entryEvents(entry: RecordEntry, table: TableState, { recordEvents }: EntryEventsContext): GameEvent[] {
  switch (entry.kind) {
    case 'move': {
      // A held play (#2057) has not landed yet: its prevents answer it first, in the play module (#3296).
      if (entry.held === true) return [];
      const moves = Array.isArray(entry.moves) ? entry.moves : [];
      // The cards the entry played from the draw deck: a download with `play` (#1811).
      const fromDeck = new Set(moves.flatMap((m) => (m?.from?.kind === 'drawDeck' ? names(m.cards) : [])));
      return [
        // A "when you play" effect's exchange (#2303), examine or reveal (#2307).
        ...moves.flatMap((m) => (Array.isArray(m?.cards) ? moveEffects(m) : []).flatMap((e) => recordEvents(e, fromDeck))),
        // A resolve's step that is one entry with the play after it (#2303).
        ...recordEvents(entry.effectOf?.effect, fromDeck),
      ];
    }
    case 'flip': {
      // The stops of its placed dilemmas' hooks are the `personnelRemoved` module's, after the reveal (#3297).
      const event = revealedEvent(table, entry);
      return event ? [event] : [];
    }
    case 'dilemmaResolved':
      // Its overcomes follow, in the module of the overcome (`dilemmaOvercome.ts`, #3301).
      return resolvedEvents(table, entry);
    case 'orderUsed':
      return [
        ...costKills(table, entry.cost?.killedPersonnel),
        ...stoppedByPlayer(table, costRecordStopped(entry.cost)),
        ...recordEvents(entry.effect),
      ];
    case 'playEffect':
    case 'orderEffect':
    case 'triggerEffect':
    case 'stateEffect':
      return recordEvents(entry.effect);
    case 'effectStep':
      // A resolve's stage after its first (#2354): Miracle Working's place of the hand on the bottom of the draw deck.
      return recordEvents({ steps: [entry.step] });
    case 'triggerUsed':
      return [
        ...costKills(table, entry.cost?.killedPersonnel),
        ...stoppedByPlayer(table, insteadStopped(entry.prevented)),
        ...costKills(table, insteadKilled(entry.prevented)),
        ...insteadRemoved(table, entry.prevented),
        // The exchange (#2303), an examine or a reveal (#2307); the overcome it transferred follows, in the module of the
        // overcome (`dilemmaOvercome.ts`, #3301).
        ...recordEvents(entry.effect),
        // Its placed dilemma's kills are the `personnelRemoved` module's, after this entry in the registry (#3297).
      ];
    default:
      return [];
  }
}

export const unmovedEvents: GameEventModule = {
  fromEntry: (entry, table, context) => entryEvents(entry, table, context),
};
