// The temporary entry of the registry of the game halves of the event kinds (#3257, #3184's Decision, point 4): every
// event kind not moved into a module yet, read as before the modules. Its `fromEntry` gives the turn events of
// `nextTurn` and `openingHand`, the events of the entry itself (the `switch` that was `entryEvents`), then those of a
// change of segment and the end of the turn; its `fromRecord` gives the events of an effect's records, the list that was
// `effectRecordEventsOf`. A reader that gives several kinds stays whole here until its last kind moves.
//
// Each batch of #3184 moves its families out of this file, and the last one deletes it. It is the one module of this
// folder that imports the readers of `gameEvents.ts` (`eventBoundary.test.ts` names it): they load in a cycle with the
// registry, so each field calls them inside its body and none binds a reader at load.

import type { GameEvent, GameEventSegment } from '../../../../../lib/triggers/model';
import { costRecordStopped, entrySegment, moveEffects, type PlayEffectRecord, type RecordEntry } from '../record/entries';
import type { TableState } from '../../tableReducer';
import {
  aboutToPlayEvents,
  attemptEvent,
  chosenEvent,
  combatEventsOf,
  completedEvent,
  costHandDiscards,
  costKills,
  costTopDiscards,
  damageRemovedEventsOf,
  discardPileEventsOf,
  downloadedEventsOf,
  drewEventsOf,
  endedOvercomeEvents,
  exchangedEventsOf,
  exchangedOvercomeEvents,
  failedEvents,
  insteadKilled,
  insteadRemoved,
  insteadStopped,
  interruptPlayedEvents,
  movedOvercomeEvents,
  placedDilemmaKills,
  placedEventsOf,
  playedEvents,
  removedFromGameEventsOf,
  resolvedEvents,
  resolvedOvercomeEvents,
  returnedEventsOf,
  revealedEvent,
  shownEventsOf,
  shuffledEventsOf,
  skillGainedEventsOf,
  skillGainedOf,
  stoppedByPlayer,
  stoppedEventsOf,
  takenEventsOf,
  unrevealedOvercomeEvents,
} from '../../gameEvents';
import { namedCard, namedCards, names, onTable, type EntryEventsContext, type GameEventModule } from './shared';

/**
 * The events of an effect's records: its draws (#2355), its exchanges (#2303), its examines and reveals (#2307), its
 * stops and unstops (#2315, #2347), its places (#2316), its takes into the hand (#2360), its destroys, discards and
 * kills (#2329), its returns to the hand (#2553), its removals from the game and of damage (#2297), its downloads (#2357), then its shuffles (#2356).
 * `played` names the cards the entry played from the draw deck, a download with `play`.
 */
const recordEventsOf = (table: TableState, effect: PlayEffectRecord | null | undefined, played?: ReadonlySet<string>): GameEvent[] => [
  ...drewEventsOf(effect),
  ...exchangedEventsOf(table, effect),
  ...shownEventsOf(table, effect),
  ...stoppedEventsOf(table, effect),
  ...combatEventsOf(table, effect),
  ...placedEventsOf(table, effect),
  ...takenEventsOf(table, effect),
  ...discardPileEventsOf(table, effect),
  ...returnedEventsOf(table, effect),
  ...skillGainedEventsOf(table, effect),
  ...removedFromGameEventsOf(table, effect),
  ...damageRemovedEventsOf(table, effect),
  ...downloadedEventsOf(table, effect, played),
  ...shuffledEventsOf(effect),
];

// The events of the entry itself, before those of a change of segment.
function entryEvents(entry: RecordEntry, table: TableState, { recordEvents }: EntryEventsContext): GameEvent[] {
  switch (entry.kind) {
    case 'move': {
      const moves = Array.isArray(entry.moves) ? entry.moves : [];
      // A held play (#2057) has not landed yet: its prevents answer it first.
      if (entry.held === true) return aboutToPlayEvents(table, moves);
      // The cards the entry played from the draw deck: a download with `play` (#1811).
      const fromDeck = new Set(moves.flatMap((m) => (m?.from?.kind === 'drawDeck' ? names(m.cards) : [])));
      return [
        ...moves.flatMap((m) => [
          ...playedEvents(table, m),
          ...movedOvercomeEvents(table, m),
          // A "when you play" effect's exchange (#2303), examine or reveal (#2307).
          ...(Array.isArray(m?.cards) ? moveEffects(m) : []).flatMap((e) => recordEvents(e, fromDeck)),
        ]),
        // A resolve's step that is one entry with the play after it (#2303).
        ...recordEvents(entry.effectOf?.effect, fromDeck),
      ];
    }
    case 'draw':
      // A solo draw of the choice gives no event of its own (#2657): step 2.c holds once the whole draw is done
      // (`drawnDilemmasEventOf`).
      if (entry.from === 'dilemmaPile') return [];
      // A held counter draw (#2439) has not drawn yet: its responses answer it first.
      if (entry.held === true) return [{ kind: 'aboutToDrawCard', count: 1 }];
      return entry.to === 'hand' ? [{ kind: 'drew', count: 1 }] : [];
    case 'openingHand':
      return [{ kind: 'drew', count: typeof entry.count === 'number' ? entry.count : 0, opening: true }];
    case 'attemptStarted':
      return [attemptEvent(table, entry.mission, entry.bot === true)];
    case 'botAttempt':
      return [
        attemptEvent(table, entry.mission, true),
        { kind: 'dilemmasDrawn', count: typeof entry.drew === 'number' ? entry.drew : 0, bot: true },
        chosenEvent(table, entry.mission, entry.unchosen, true),
      ];
    case 'botDrew':
      return [
        { kind: 'dilemmasDrawn', count: typeof entry.drew === 'number' ? entry.drew : 0, bot: true },
        chosenEvent(table, entry.mission, entry.unchosen, true),
      ];
    case 'attemptPhase':
      // A solo game's move to facing is 2.d (#2176); a move back to the choice gives nothing, and a bot game's
      // stack was chosen at its Start.
      return entry.phase === 'face' && table.attempt?.botSpend === undefined
        ? [chosenEvent(table, entry.mission, entry.unchosen, false)]
        : [];
    case 'missionCompleted': {
      const event = entry.completed === true ? completedEvent(table, entry) : null;
      // Ba'ku Planet (#1909): the personnel its completion killed, after the completion.
      const killed = entry.completed === true ? names(entry.effect?.killed) : [];
      const kills: GameEvent[] = killed.length
        ? [{ kind: 'killed', cards: namedCards(table, killed, (f) => f.place === 'discard'), byDilemma: false }]
        : [];
      return [...(event ? [event] : []), ...kills];
    }
    case 'flip': {
      const event = revealedEvent(table, entry);
      // The stops of the placed dilemmas' 3.g hooks the reveal applied (#2185), each by the placed dilemma.
      const hooks: GameEvent[] = (Array.isArray(entry.hooks) ? entry.hooks : []).flatMap((h) => {
        const cards = names(h?.cards);
        return cards.length && typeof h.by === 'string'
          ? [{ kind: 'stopped' as const, cards: namedCards(table, cards, onTable), byDilemma: true, dilemma: { name: h.by } }]
          : [];
      });
      return [...(event ? [event] : []), ...hooks];
    }
    case 'dilemmaResolved':
      return [...resolvedEvents(table, entry), ...resolvedOvercomeEvents(table, entry)];
    case 'attemptEnded':
      return [...endedOvercomeEvents(table, entry), ...failedEvents(table, entry)];
    case 'stopped':
      return entry.stopped === true ? stoppedByPlayer(table, names(entry.cards)) : [];
    case 'counterLimit':
      return stoppedByPlayer(table, names(entry.stopped));
    case 'chargeCorrected':
      return [
        ...(entry.used?.effect === 'stop' && typeof entry.used.name === 'string'
          ? [{ kind: 'stopped' as const, cards: [{ id: entry.used.id, name: entry.used.name }], byDilemma: false }]
          : []),
        // The cards a `discardTop` choice of the play discarded (#1744).
        ...costTopDiscards(table, { discardedTop: entry.discarded }),
      ];
    case 'orderUsed':
      return [
        ...costKills(table, entry.cost?.killedPersonnel),
        ...stoppedByPlayer(table, costRecordStopped(entry.cost)),
        ...recordEvents(entry.effect),
        ...(entry.played ? interruptPlayedEvents(table, entry.id, entry.card) : []),
        ...costTopDiscards(table, entry.cost),
        ...costHandDiscards(table, entry.cost, entry.card),
      ];
    case 'playEffect':
    case 'orderEffect':
    case 'triggerEffect':
    case 'stateEffect':
      return recordEvents(entry.effect);
    case 'effectStep':
      // A resolve's stage after its first (#2354): Miracle Working's place of the hand on the bottom of the draw deck.
      return recordEvents({ steps: [entry.step] });
    case 'attemptAbilityUsed':
    case 'attemptAbilityEffect':
      return [
        // An attempt ability's examine of the top dilemma (#2194, #2307): the card by its id alone.
        ...(entry.examinedTop === true && typeof entry.dilemmaId === 'string'
          ? [{ kind: 'cardsExamined' as const, from: 'dilemmaStack' as const, count: 1, ids: [entry.dilemmaId] }]
          : []),
        // Of the bottom dilemma (#2618).
        ...(entry.examinedBottom === true && typeof entry.examinedId === 'string'
          ? [{ kind: 'cardsExamined' as const, from: 'dilemmaStack' as const, count: 1, ids: [entry.examinedId] }]
          : []),
        // The verb gain (#2331): the target and each skill it gained, once (#2398).
        ...(typeof entry.target === 'string'
          ? skillGainedOf(
              table,
              namedCard(table, entry.target, onTable),
              typeof entry.skill === 'string' && entry.skill ? [entry.skill] : names(entry.skills),
            )
          : []),
        // The play of an interrupt from the hand by its use (#2675), as an order's or a response's (#2596).
        ...(entry.kind === 'attemptAbilityUsed' && entry.played === 'discarded' ? interruptPlayedEvents(table, entry.id, entry.card) : []),
        ...costTopDiscards(table, entry.cost),
        ...costHandDiscards(table, entry.cost, entry.card),
        // The kill of its cost (#2841, Lyndsay Ballard Back From the Dead), after the others for an older save's records.
        ...costKills(table, entry.cost?.killedPersonnel),
      ];
    // A revealed dilemma's destroy of events (#3309): heard as any destroy, Medical Teams' "When this event is destroyed".
    case 'revealEventsDestroyed':
      return recordEvents({
        steps: [{ step: 'destroy', cards: names(entry.cards), ...(entry.placedOn ? { placedOn: entry.placedOn } : {}) }],
      });
    case 'triggerUsed':
      return [
        ...costKills(table, entry.cost?.killedPersonnel),
        ...stoppedByPlayer(table, insteadStopped(entry.prevented)),
        ...costKills(table, insteadKilled(entry.prevented)),
        ...insteadRemoved(table, entry.prevented),
        // The exchange, then the overcome it transferred (#2303); an examine or a reveal (#2307).
        ...recordEvents(entry.effect),
        ...exchangedOvercomeEvents(table, entry),
        ...unrevealedOvercomeEvents(table, entry),
        ...placedDilemmaKills(table, entry),
        ...(entry.cost?.played && typeof entry.target?.source === 'string'
          ? interruptPlayedEvents(table, entry.target.source, String(entry.card ?? ''))
          : []),
        ...costTopDiscards(table, entry.cost),
        ...costHandDiscards(table, entry.cost, String(entry.card ?? '')),
      ];
    default:
      return [];
  }
}

function unmovedEventsOf(entry: RecordEntry, table: TableState, context: EntryEventsContext): GameEvent[] {
  const { previous } = context;
  const before: GameEventSegment = previous ? entrySegment(previous) : 'playAndDraw';
  if (entry.kind === 'nextTurn') {
    return [
      { kind: 'segmentEnded', segment: before },
      { kind: 'turnStarted', turn: entry.turn },
      { kind: 'segmentStarted', segment: 'playAndDraw' },
    ];
  }
  const events: GameEvent[] = [];
  if (entry.kind === 'openingHand') {
    events.push({ kind: 'turnStarted', turn: entry.turn, first: true }, { kind: 'segmentStarted', segment: 'playAndDraw' });
  }
  events.push(...entryEvents(entry, table, context));
  const after = entrySegment(entry);
  if (after !== before) events.push({ kind: 'segmentEnded', segment: before }, { kind: 'segmentStarted', segment: after });
  // The discard segment is the end of the turn (#1946): its "at the end of this turn" actions come before `nextTurn`.
  if (after === 'discard' && before !== 'discard') events.push({ kind: 'turnEnding', turn: entry.turn });
  return events;
}

export const unmovedEvents: GameEventModule = {
  fromEntry: (entry, table, context) => unmovedEventsOf(entry, table, context),
  fromRecord: (table, effect, played) => recordEventsOf(table, effect, played),
};
