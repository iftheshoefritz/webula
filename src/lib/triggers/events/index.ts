// The registry of the event kinds (#3256, batch 0 of #3184): one spec for each `GameEventKind` (`contract.ts`), its step,
// the cards it is about and the mission slot it is at. A kind with no entry is a type error at `EVENT_SPECS`. The places
// across kinds read it: `STEP_OF_EVENT`, `eventSubjects` and `eventMissionIndex` in `../model.ts`.
//
// A kind moved into a module (#3257, batches 1 on of #3184) has its data half in this folder: its shape, a row of the
// type map `EventBodyOf`, which `GameEventBody` of `../model.ts` joins; its spec, entered in `EVENT_SPECS`; and its
// filters. Its game half, the reader of the log, is in `src/app/decks/practice/game/events/`. The kinds not moved yet
// keep their shapes in `../model.ts`, their filters in `../titles/` and their readers in `gameEvents.ts`.
//
// `../model.ts` reads this registry as a value at load, so a file of this folder imports nothing but types from
// `../model` and `../index`, and nothing from `src/app` (`eventBoundary.test.ts`).

import type { GameEventCard, GameEventKind, GameEventOf } from '../model';
import type { EventSpec } from './contract';
import { shipMovedSpec, type ShipMovedEvent } from './shipMoved';

export type { EventSpec } from './contract';

/** The shape of each kind moved into a module, by kind (#3257): `GameEventBody` of `../model.ts` joins them. */
export interface EventBodyOf {
  shipMoved: ShipMovedEvent;
}

const none = (): GameEventCard[] => [];
const cards = (e: { cards: GameEventCard[] }): GameEventCard[] => e.cards;
const personnel = (e: { personnel: GameEventCard[] }): GameEventCard[] => e.personnel;
const dilemma = (e: { dilemma: GameEventCard }): GameEventCard[] => [e.dilemma];
const atMission = (e: { missionIndex?: number }): number | undefined => e.missionIndex;

/**
 * The spec of each kind, one entry each: a kind with no entry is a type error here.
 *
 * The steps (#2005): Glossary › playing a card, step 8 (p. 18), for a play; Glossary › attempting missions (pp. 15–16):
 * 1.b, 2.a, 2.c, 2.e, 3.b, 3.d, 3.g, 3.i, 4.a (and just before it), 5.b and 5.d; the turn's start, its segments and its
 * end (Turn Sequence, p. 8; Discard Excess Cards, p. 13); a ship's move (2. Execute Orders › Order – Move a Ship, p. 10).
 *
 * The subjects: the played card, the stopped, killed, placed in the brig or taken command of, the personnel facing a
 * dilemma or about to face one (#2185), the attempting personnel about to have dilemmas drawn against them (#2151), the
 * dilemma overcome ("When this dilemma is overcome", #2087).
 *
 * The mission: a moved ship's destination, and the slot of the kinds that carry one. `dilemmasDrawn` and `placed` carry
 * an optional `missionIndex` that `eventMissionIndex` has never given; they keep no mission here (#3184, open question 3).
 */
export const EVENT_SPECS: { [K in GameEventKind]: EventSpec<GameEventOf<K>> } = {
  played: { step: 'play.played', subjects: (e) => [e.card], missionIndex: atMission },
  aboutToPlay: { step: 'play.prevent', subjects: (e) => [e.card], missionIndex: atMission },
  aboutToDrawCard: { step: 'cards.aboutToDraw', subjects: none },
  drew: { step: 'cards.drawn', subjects: none },
  attemptStarted: { step: 'attempt.begins', subjects: none, missionIndex: atMission },
  aboutToDrawDilemmas: { step: 'attempt.aboutToDrawDilemmas', subjects: personnel, missionIndex: atMission },
  // Its `missionIndex` is not the event's mission (see above).
  dilemmasDrawn: { step: 'attempt.drawnDilemmas', subjects: none },
  dilemmasChosen: { step: 'attempt.chosenDilemmas', subjects: none, missionIndex: atMission },
  aboutToRevealDilemma: { step: 'dilemma.aboutToReveal', subjects: personnel, missionIndex: atMission },
  dilemmaRevealed: { step: 'dilemma.revealed', subjects: (e) => [e.dilemma, ...(e.facing ?? [])], missionIndex: atMission },
  aboutToFaceDilemma: { step: 'dilemma.aboutToFace', subjects: personnel, missionIndex: atMission },
  dilemmaResolved: { step: 'dilemma.resolved', subjects: dilemma },
  facingDilemma: { step: 'dilemma.action', subjects: personnel, missionIndex: atMission },
  aboutTo: { step: 'dilemma.action', subjects: cards, missionIndex: atMission },
  aboutToOvercome: { step: 'dilemma.aboutToOvercome', subjects: dilemma, missionIndex: atMission },
  aboutToReturn: { step: 'dilemma.aboutToReturn', subjects: dilemma, missionIndex: atMission },
  dilemmaOvercome: { step: 'dilemma.overcome', subjects: dilemma, missionIndex: atMission },
  missionCompleted: { step: 'mission.completed', subjects: none, missionIndex: atMission },
  checkingRequirements: { step: 'attempt.checkingRequirements', subjects: personnel, missionIndex: atMission },
  aboutToFail: { step: 'attempt.aboutToFail', subjects: cards, missionIndex: atMission },
  attemptFailed: { step: 'attempt.failed', subjects: (e) => e.involved, missionIndex: atMission },
  shipMoved: shipMovedSpec,
  combatBegan: { step: 'combat.begins', subjects: personnel, missionIndex: atMission },
  inCombat: { step: 'combat.inProgress', subjects: personnel, missionIndex: atMission },
  combatResult: { step: 'combat.result', subjects: personnel, missionIndex: atMission },
  combatEnded: { step: 'combat.ends', subjects: personnel, missionIndex: atMission },
  engagementBegan: { step: 'engagement.begins', subjects: (e) => [...e.ships, ...e.personnel], missionIndex: atMission },
  engagementResult: { step: 'engagement.result', subjects: (e) => [...e.ships, ...e.personnel], missionIndex: atMission },
  engagementEnded: { step: 'engagement.ends', subjects: (e) => [...e.ships, ...e.personnel], missionIndex: atMission },
  exchanged: { step: 'cards.exchanged', subjects: (e) => [...e.original, ...e.replacement] },
  // Its `missionIndex` is not the event's mission (see above).
  placed: { step: 'cards.placed', subjects: cards },
  aboutToTake: { step: 'cards.aboutToTake', subjects: cards },
  taken: { step: 'cards.taken', subjects: cards },
  cardsExamined: { step: 'cards.examined', subjects: none },
  cardsRevealed: { step: 'cards.revealed', subjects: cards },
  destroyed: { step: 'cards.destroyed', subjects: cards },
  returned: { step: 'cards.returned', subjects: cards },
  // The discarded cards (#2958), "When you discard this personnel from the top of your deck".
  discarded: { step: 'cards.discarded', subjects: (e) => e.cards ?? [] },
  removedFromGame: { step: 'cards.removedFromGame', subjects: cards },
  damageRemoved: { step: 'damage.removed', subjects: cards },
  downloaded: { step: 'cards.downloaded', subjects: none },
  shuffled: { step: 'cards.shuffled', subjects: none },
  skillGained: { step: 'skill.gained', subjects: cards },
  stopped: { step: 'stopped', subjects: cards },
  unstopped: { step: 'unstopped', subjects: cards },
  killed: { step: 'killed', subjects: cards },
  brigged: { step: 'brigged', subjects: cards },
  commandLost: { step: 'command.lost', subjects: cards },
  turnStarted: { step: 'turn.start', subjects: none },
  segmentStarted: { step: 'segment.started', subjects: none },
  segmentEnded: { step: 'segment.ended', subjects: none },
  turnEnding: { step: 'turn.end', subjects: none },
};

/**
 * Whether the code knows `e`'s kind. It tests the registry's own keys, so a kind of a saved game that the code no longer
 * knows, or a name such as `toString`, is not known: it has no step, no subjects and no mission.
 */
export const isKnownEvent = (e: { kind: string }): boolean => Object.prototype.hasOwnProperty.call(EVENT_SPECS, e.kind);
