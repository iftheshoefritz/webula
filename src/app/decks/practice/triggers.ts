// The trigger offers of the practice table (#1903, part 1 of #1867), derived from the effective log and never
// stored: no `TableState` field holds an offer, and a save needs no migration. `TriggerOffers` shows them (#1904).

import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf, rowCardTitleOf, rowPrintedCardTitleOf } from '../../../lib/cardTitle';
import { downloadTakes, isDamageCard } from '../../../lib/effectSteps';
import { isHeadquarters } from '../../../lib/playPlaces/words';
import { missions, personnel, type TableView, type ViewCard } from '../../../lib/tableView';
import { presentWithSource } from '../../../lib/triggers/titles/aboutTo';
import {
  eventMissionIndex,
  eventPerSubject,
  eventSubjects,
  namesEventSubject,
  onRevealedCard,
  presentSubjectOf,
  responseOfRow,
  returnsRevealedDilemma,
  RULE_TRIGGER_ROWS,
  STEP_OF_EVENT,
  openedWhile,
  triggerRowsAt,
  triggerRowsAtStep,
  triggerRowsOf,
} from '../../../lib/triggers';
import type { GameEvent, GameEventKind, TriggerContext, TriggerRow } from '../../../lib/triggers';
import { costAnchoredOnSubject, costPickCount, type Cost, type CostStep, type HandPick } from '../../../lib/costSteps';
import { modelOf, pileTitleOf } from '../../../lib/dilemmaBot/pile/registry';
import {
  aboutToDrawEventOf,
  drawnDilemmasEventOf,
  aboutToEventOf,
  aboutToFailEventOf,
  aboutToFaceEventOf,
  aboutToOvercomeEventOf,
  aboutToReturnEventOf,
  aboutToRevealEventOf,
  checkingRequirementsEventOf,
  continuedEventsOf,
  dilemmaRevealedEventOf,
  facingDilemmaEventOf,
  gameEventsOf,
} from './gameEvents';
import { botResolveOf } from './attempt';
import { gameReducer } from './game/gameReducer';
import { eventModuleOf } from './game/events';
import { inCombatEventOf } from './game/events/combat';
import { effectSubjectOf, triggerPlayerSteps, type EffectSubject } from './game/pending';
import { joinableEngagementOf, joinCandidatesOf, strengthCombatOf } from './game/combat';
import type { GameState } from './game/state';
import {
  entrySegment,
  eventAddressKey,
  sameTriggerTarget,
  type AttemptAbilityUse,
  type RecordEntry,
  type TriggerEventAddress,
  type TriggerTarget,
} from './game/record/entries';
import {
  abilityUsable,
  attemptAbilityUsesOf,
  effectiveRecord,
  turnMissionFactsOf,
  gameCompletionsOf,
  turnPlaysOf,
} from './game/record/facts';
import { attemptAbilitiesOfTitle, bansAboutToReveal } from '../../../lib/attemptAbilities';
import { missionModelOf } from '../../../lib/missionModels';
import { ONCE_PER_DILEMMA } from '../../../lib/useLimit';
import { responseWindowOf, type ResponseWindow } from './responseWindow';
import { chooseOnePayable, costCandidates, costPayable } from './orders';
import { playPlacesOf } from './playPlaces';
import { placedTurnEndActs, placedTurnEndDilemmasOf } from './placedTurnEnd';
import { commanderInPlayOf, ownerOf } from './playRules';
import { attemptingCards, findInstanceAnywhere, resolvingTop, type CardInstance, type TableAction, type TableState } from './tableReducer';
import { resolvingPlayEntryOf, resolvingTopRecord } from './game/effectInProgress';
import { tableViewOf, viewCardOf } from './tableView';
import { asIfInHandOf } from './playFrom';
import { cannotUseOnTable } from './game/select';

/** One offer: its address, its row, the event that fired it, and its source card (null for the bot's deck). */
export interface TriggerOffer {
  target: TriggerTarget;
  row: TriggerRow;
  event: GameEvent;
  source: CardInstance | null;
  /** The source card's display name, or the row's title for the bot's deck. */
  name: string;
  /** The target of the use that set up a delayed row (#2815), which its `eventSubject` steps act on, by instance id. */
  usedOn?: string;
}

// The entries that follow an action and belong to it, so they end none of its offers: a trigger taken or skipped,
// and the steps of an effect or a correction addressed to the action's entry, or a stage of the resolving event.
function followsEntry(entry: RecordEntry): { entry?: number } | null {
  switch (entry.kind) {
    case 'triggerUsed':
    case 'triggerEffect':
    case 'triggerSkipped':
    case 'playEffect':
    case 'chargeCorrected':
      return { entry: entry.target?.entry };
    case 'orderEffect':
    case 'dilemmaContinued':
      return { entry: entry.target };
    case 'effectStep':
    case 'triggersPassed':
      return {};
    default:
      return null;
  }
}

// The entries of `followsEntry` that hold the steps of an effect; an order's has its own reading in `offersOf`.
const EFFECT_ENTRIES: RecordEntry['kind'][] = ['effectStep', 'playEffect', 'triggerUsed', 'triggerEffect', 'chargeCorrected'];

/** The index of the last action entry of `log`, the one whose offers stand, or -1 when a later action ended them. */
export function lastActionEntry(log: RecordEntry[]): number {
  const addressed: (number | undefined)[] = [];
  for (let i = log.length - 1; i >= 0; i--) {
    const follows = followsEntry(log[i]);
    if (!follows) return addressed.every((e) => e === undefined || e === i) ? i : -1;
    addressed.push(follows.entry);
  }
  return -1;
}

const titleKey = (c: CardInstance): string => (c.card ? cardTitleOf(cardDisplayName(c.card)).toLowerCase() : '');

// The cards of `row`'s title in its source place, each with the slot it stands at, for the event `event`. A card that
// cannot use its abilities for a time (#2483) is no source; a stopped card still is, as before (the owner's decision).
function sourcesOf(row: TriggerRow, event: GameEvent, table: TableState): { instance: CardInstance | null; slot?: number }[] {
  return placedSourcesOf(row, event, table).filter(({ instance }) => !instance || !cannotUseOnTable(table, instance.id));
}

function placedSourcesOf(row: TriggerRow, event: GameEvent, table: TableState): { instance: CardInstance | null; slot?: number }[] {
  const key = row.title.toLowerCase();
  const titled = (c: CardInstance) => titleKey(c) === key;
  switch (row.source) {
    case 'core':
      return table.core.filter(titled).map((instance) => ({ instance }));
    case 'hand':
      // The hand, and the interrupts a `playFrom` row lets the player play as if they were in hand (#2517).
      return asIfInHandOf(table)
        .filter((c) => titled(c.instance))
        .map(({ instance }) => ({ instance }));
    case 'missionCard':
      return table.missions.flatMap((slot, i) => (slot.mission?.placedOn ?? []).filter(titled).map((instance) => ({ instance, slot: i })));
    case 'mission':
      return table.missions.flatMap((slot, i) => (slot.mission && titled(slot.mission) ? [{ instance: slot.mission, slot: i }] : []));
    case 'beneathMission':
      return table.missions.flatMap((slot, i) => slot.underMission.filter(titled).map((instance) => ({ instance, slot: i })));
    case 'discardPile':
      return table.discard.filter((c) => titled(c) && !c.removedFromGame).map((instance) => ({ instance }));
    case 'drawDeck':
      // A card in the draw deck (#2958): its first copy alone, as a use of any copy is the same.
      return table.drawDeck
        .filter(titled)
        .slice(0, 1)
        .map((instance) => ({ instance }));
    case 'table':
      return table.missions.flatMap((slot, i) =>
        [...slot.awayTeam, ...slot.ships.flatMap((ship) => [ship, ...(ship.crew ?? [])])]
          .filter(titled)
          .map((instance) => ({ instance, slot: i })),
      );
    case 'self':
      return eventSubjects(event).flatMap((card) => {
        const instance = card.id ? findInstanceAnywhere(table, card.id)?.instance : undefined;
        return instance && titled(instance) ? [{ instance }] : [];
      });
    case 'botDeck':
      // The bot decides its own rows where it acts (a redraw: `botRedraws`, #1906), so they are never
      // the player's offers, and a game by hand has no bot deck.
      return [];
    case 'damagedShipAtHeadquarters':
      return damagedShipsAtHeadquarters(table);
    case 'placedBotDilemma':
      // A bot dilemma on the player's table whose end-of-turn clause would act (#2191): Nanite Attack with no personnel
      // aboard, or Programmed Compulsion with no staffed ship there, is offered nothing.
      return placedTurnEndDilemmasOf(table)
        .filter((p) => titled(p.instance) && placedTurnEndActs(table, p))
        .map((p) => ({ instance: p.instance, slot: p.slot }));
  }
}

// The ships of the removal of damage at a headquarters (#2188, `DAMAGE_RULE_ROW`), each with its slot: a ship with a
// Damage card placed on it, on the ship row of a headquarters mission "where you would be allowed to play that ship"
// (Other Important Rules › Damage, p. 14), the check of the play-place highlight (`playPlacesOf`).
function damagedShipsAtHeadquarters(table: TableState): { instance: CardInstance; slot: number }[] {
  return table.missions.flatMap((slot, i) =>
    isHeadquarters(slot.mission?.card ?? null)
      ? slot.ships.flatMap((ship) =>
          ship.card && (ship.placedOn ?? []).some((c) => isDamageCard(c.card)) && playPlacesOf(ship.card, table)?.shipRows.has(i)
            ? [{ instance: ship, slot: i }]
            : [],
        )
      : [],
  );
}

// Whether `row` is a rule of the table's (#2188), whose source is no card of its title.
const isRuleRow = (row: TriggerRow): boolean => RULE_TRIGGER_ROWS.includes(row);

/**
 * The card name a log entry records for an offer: its source card's display name, or for a rule's offer (#2188) the
 * rule's name, by which `triggerRowsOf` finds the row again.
 */
export const offerCardOf = (offer: Pick<TriggerOffer, 'row' | 'name'>): string => (isRuleRow(offer.row) ? offer.row.title : offer.name);

/**
 * The label of a mission of the player's by which the dilemma of `event` cannot be prevented (#2862, a `noPrevent` row
 * of the mission registry, Iota Geminorum IV's "{Infestation} cannot be prevented."), or undefined: a revealed dilemma,
 * or the dilemma of a pending action. Every mission of the solo table is the player's.
 */
export function unpreventableBy(view: TableView, event: GameEvent): string | undefined {
  const dilemma = event.kind === 'dilemmaRevealed' || (event.kind === 'aboutTo' && event.byDilemma) ? event.dilemma : undefined;
  if (!dilemma) return undefined;
  const title = (event.kind === 'dilemmaRevealed' && event.cardTitle) || cardTitleOf(dilemma.name);
  const type = event.kind === 'dilemmaRevealed' ? event.dilemmaType : undefined;
  for (const m of view.missions) {
    const model = missionModelOf(m.card?.title);
    for (const a of model?.abilities ?? []) {
      if (a.trigger !== 'onDilemmaReveal' || a.reveal.kind !== 'noPrevent') continue;
      const test = a.reveal.dilemma;
      if (
        (test.title === undefined || test.title.toLowerCase() === title.toLowerCase()) &&
        (test.titleStartsWith === undefined || title.toLowerCase().startsWith(test.titleStartsWith.toLowerCase())) &&
        (test.kind === undefined || test.kind === type)
      )
        return model!.label;
    }
  }
  return undefined;
}

// Whether the event passes the row's filter, read with the source card.
function eventPasses(row: TriggerRow, event: GameEvent, context: TriggerContext, sourceId: string | undefined): boolean {
  const filter = row.event;
  if (filter.self && !eventSubjects(event).some((c) => c.id !== undefined && c.id === sourceId)) return false;
  if (filter.byDilemma !== undefined && 'byDilemma' in event && event.byDilemma !== filter.byDilemma) return false;
  // The cover of a completion (#2262): an event from an entry from before records no users, so the row does not fire.
  if (filter.cover) {
    const users = event.kind === 'missionCompleted' ? (event.usedSkills ?? []) : [];
    if (filter.cover === 'user' ? !users.some((u) => u.id === sourceId) : !users.length) return false;
  }
  // A dilemma that cannot be prevented (#2862) is offered no prevent.
  if (responseOfRow(row).kind === 'prevent' && unpreventableBy(context.view, event)) return false;
  if (filter.mission) {
    const index = eventMissionIndex(event);
    if (index === undefined || !missions(context.view, { ...filter.mission, index }).length) return false;
  }
  return !filter.where || filter.where(event as never, context);
}

/**
 * Whether a row that reads the cover of a completion (#2262, `TriggerEvent.cover`) has a card in its source place on
 * `table`, for a completion at `missionIndex`: then the completion asks the player for its cover (#2269). Read from the
 * rows alone, so a new card with such a row makes the completion ask with no edit here.
 */
export function completionReadsCover(
  table: TableState,
  missionIndex: number,
  rows: readonly TriggerRow[] = triggerRowsAtStep('mission.completed', 'missionCompleted'),
): boolean {
  const event: GameEvent = { kind: 'missionCompleted', missionIndex, quadrant: '', type: '', requirements: '', involved: [] };
  // A source on a mission card or a mission is the card there: one on another mission does not read this completion
  // (#2263, Hostile Takeover on another mission).
  const here = (row: TriggerRow, slot: number | undefined) =>
    (row.source !== 'missionCard' && row.source !== 'mission') || slot === missionIndex;
  return rows.some(
    (row) => row.event.kind === 'missionCompleted' && !!row.event.cover && sourcesOf(row, event, table).some(({ slot }) => here(row, slot)),
  );
}

// Whether the card `id` used its attempt ability `ability` with a kill at the end of the turn (#1835) in the turn
// `turn`, in an entry before `index`.
const setUpBefore = (log: RecordEntry[], index: number, id: string, ability: number, turn: number): boolean =>
  setUpIndex(log, index, id, ability, turn) >= 0;

// A use nested in a dilemma's entry (#2069) stands at the index of that entry.
const setUpIndex = (log: RecordEntry[], index: number, id: string, ability: number, turn: number): number =>
  log
    .slice(0, index)
    .findIndex(
      (e) => e.turn === turn && attemptAbilityUsesOf(e).some((u) => u.id === id && u.ability === ability && u.killAtEndOfTurn === true),
    );

// The latest use of the attempt ability `ability` by the card `id` since the latest start of an attempt before the entry
// `index` (#2197), that entry itself too: a use nested in a dilemma's entry stands at that entry.
function usedInThisAttempt(log: RecordEntry[], index: number, id: string, ability: number): AttemptAbilityUse | undefined {
  for (let i = Math.min(index, log.length - 1); i >= 0; i--) {
    const use = attemptAbilityUsesOf(log[i]).findLast((u) => u.id === id && u.ability === ability);
    if (use) return use;
    if (log[i].kind === 'attemptStarted') return undefined;
  }
  return undefined;
}

// The target of the use that set up the delayed row `row` in the attempt that ends (#2815), while it is in an away team
// or a crew: a stopped one too, as the fail stops every involved personnel first (Glossary › attempting missions, 5.c,
// p. 16) and the text acts at the end of the attempt.
function delayedTargetOf(table: TableState, log: RecordEntry[], index: number, id: string, row: TriggerRow): string | undefined {
  const target = usedInThisAttempt(log, index, id, row.afterAbility ?? -1)?.targetId;
  return table.missions.some((m) => [m.awayTeam, ...m.ships.map((s) => s.crew ?? [])].some((g) => g.some((c) => c.id === target)))
    ? target
    : undefined;
}

// Whether a delayed row (#1835) is offered at `event` of the entry `index`: at the end of the turn the ability was used
// in (#1946); or, for a save from before #1946 whose turn ended with no discard segment after the use, at the start
// of the next turn.
//
// A row on the end of an attempt (#2197), Cavit Apprehensive First Officer's "If you do this and fail this mission
// attempt, kill this personnel. Otherwise he is stopped.": offered at the `attemptFailed` or `missionCompleted` event
// when the card used the ability since the start of the attempt that ends.
function delayedOffered(log: RecordEntry[], index: number, id: string, ability: number, event: GameEvent): boolean {
  if (event.kind === 'attemptFailed' || event.kind === 'missionCompleted') return !!usedInThisAttempt(log, index, id, ability);
  if (event.kind === 'turnEnding') return setUpBefore(log, index, id, ability, event.turn);
  if (event.kind !== 'turnStarted') return false;
  const used = setUpIndex(log, index, id, ability, event.turn - 1);
  return used >= 0 && !log.slice(used + 1, index).some((e) => e.turn === event.turn - 1 && entrySegment(e) === 'discard');
}

// The rows that `event` opens, by its step (#2005): a `turnStarted` also offers the delayed rows of an old save's turn
// (#1946), which wait for the end of the turn. A moment of a faced dilemma (#2075) opens the "When … facing a dilemma"
// rows of 3.i, an action of the dilemma; the 3.g rows, "about to face", wait for their own event since #2185
// (`aboutToFaceEventOf`). A pending action of a dilemma (#2076) opens the "about to" rows of 3.i.
export const rowsAt = (event: GameEvent): readonly TriggerRow[] =>
  event.kind === 'turnStarted'
    ? [...triggerRowsAt(event), ...triggerRowsAtStep('turn.end', 'turnEnding').filter((r) => r.afterAbility !== undefined)]
    : event.kind === 'facingDilemma' || event.kind === 'aboutTo'
      ? triggerRowsAtStep('dilemma.action', event.kind)
      : triggerRowsAt(event);

// Every card of the table by its display name, with its card title: a log names a card by its whole name, "Tuvok Chief of
// Security", whose title alone its row knows (#1971).
function cardTitlesOf(table: TableState): Map<string, string> {
  const titles = new Map<string, string>();
  const add = (cards: readonly CardInstance[]) =>
    cards.forEach((c) => {
      if (c.card) titles.set(cardDisplayName(c.card), rowCardTitleOf(c.card));
      add(c.crew ?? []);
      add(c.placedOn ?? []);
    });
  table.missions.forEach((slot) => add([...(slot.mission ? [slot.mission] : []), ...slot.ships, ...slot.awayTeam, ...slot.underMission]));
  add([...table.core, ...table.brig, ...table.hand, ...table.discard, ...table.drawDeck, ...table.resolving]);
  add([...(table.botBrig ?? []), ...(table.botCommanded ?? [])]);
  return titles;
}

// The card titles of the cards downloaded in the table's turn (#2958), from the `downloaded` events of its entries.
function turnDownloadedTitlesOf(log: RecordEntry[], table: TableState): string[] {
  const names = log
    .flatMap((e, i) => (e.turn === table.turn ? gameEventsOf(e, table, log[i - 1]) : []))
    .flatMap((ev) => (ev.kind === 'downloaded' ? ev.cards.map((c) => c.name) : []));
  if (!names.length) return [];
  const titles = cardTitlesOf(table);
  return names.map((name) => titles.get(name) ?? cardTitleOf(name).toLowerCase());
}

/**
 * The view a trigger's filter and condition read (#2189): the table, with the facts of its turn from the log, the cards
 * played (`playsThisTurn`, Learning Curve's "if you played two or more [Maq] personnel this turn"), the missions
 * attempted (Meridian's front) and the missions that turned over (Meridian's back).
 */
export const triggerViewOf = (table: TableState, log: RecordEntry[]): TableView => ({
  ...tableViewOf(table, [], turnPlaysOf(log, table.turn)),
  thisTurn: { ...turnMissionFactsOf(log, table), downloaded: turnDownloadedTitlesOf(log, table) },
  // The missions completed this game, in order (#2561), Disinterested Visitant's "the first mission you completed".
  completions: gameCompletionsOf(log, table),
});

/**
 * The address of each event of `events`, the list of one entry (#3260, `TriggerEventAddress`): its kind, and how many
 * events of that kind come before it.
 */
export function eventAddressesOf(events: readonly GameEvent[]): TriggerEventAddress[] {
  const seen = new Map<GameEventKind, number>();
  return events.map(({ kind }) => {
    const n = seen.get(kind) ?? 0;
    seen.set(kind, n + 1);
    return { kind, n };
  });
}

// The address of the event of a window with no event of its own at its entry (#3260): its kind, and its round, 0 for a
// window that has one.
const windowAddressOf = (event: GameEvent, round = 0): TriggerEventAddress => ({ kind: event.kind, n: round });

// The offers of the event `event`, at `address` of the entry `at`, less those `records` took or skipped: each row it opens
// whose source card stands in its place, whose limit allows another use, and whose filter and condition hold. A
// "When … facing a dilemma" row (#2075), a "When … about to face" row of 3.g (#2185) and a "When … about to be revealed"
// row of 3.b (#2186), is also limited to one use on the dilemma, by the rule and not by its text: "Response actions triggered "when" personnel are "facing a
// dilemma" can only be used once per dilemma" (Rulebook v4, Glossary › actions › Response actions, p. 15).
function eventOffers(
  table: TableState,
  log: RecordEntry[],
  at: number,
  event: GameEvent,
  address: TriggerEventAddress,
  records: (TriggerTarget | undefined)[],
  viewOf: () => TableView,
  action?: number,
): TriggerOffer[] {
  const offers: TriggerOffer[] = [];
  const faced =
    event.kind === 'facingDilemma' || event.kind === 'aboutToFaceDilemma' || event.kind === 'aboutToRevealDilemma'
      ? event.dilemma.id
      : undefined;
  // The dilemma a `per: 'dilemma'` limit counts by: the faced one, or the dilemma of a pending action (#2504, The Die Is
  // Cast's "You may do this only once each dilemma."), whose use records it as the faced dilemma.
  const limitDilemma = faced ?? (event.kind === 'aboutTo' ? event.dilemma.id : undefined);
  for (const row of rowsAt(event)) {
    // Select again and Dessert Disaster (#1905) are taken on the revealed dilemma's own buttons, never as chips.
    if (onRevealedCard(row)) continue;
    const rowIndex = triggerRowsOf(row.title).indexOf(row);
    for (const { instance, slot } of sourcesOf(row, event, table)) {
      const source = instance ? instance.id : 'botDeck';
      const rule = isRuleRow(row) ? { rule: true as const } : {};
      const target: TriggerTarget = {
        entry: at,
        source,
        row: rowIndex,
        event: address,
        ...(action !== undefined ? { action } : {}),
        ...rule,
      };
      if (records.some((r) => r && sameTriggerTarget(r, target))) continue;
      const key = { kind: 'trigger' as const, id: source, index: rowIndex, ...rule, ...(row.limit?.allCopies ? { title: row.title } : {}) };
      if (!abilityUsable(log, table.turn, key, row.limit, limitDilemma)) continue;
      // A save from before #2140 counts a use of a whole dilemma's prevent by its `dilemmaResolved` entry alone.
      if (instance?.card && preventsRevealedDilemma(row) && !abilityUsable(log, table.turn, legacyPreventKey(instance), row.limit))
        continue;
      // A "While … facing a dilemma" row (#2600) is no response, and has no such limit (`openedWhile`).
      if (faced !== undefined && !openedWhile(row) && !abilityUsable(log, table.turn, key, ONCE_PER_DILEMMA, faced)) continue;
      const sourceCard: ViewCard | null = instance ? viewCardOf(instance) : null;
      const context: TriggerContext = {
        view: viewOf(),
        source: sourceCard,
        ...(slot !== undefined ? { sourceSlot: viewOf().missions[slot] } : {}),
      };
      if (!eventPasses(row, event, context, instance?.id)) continue;
      // A cost the table cannot pay in full (#2082, #2083, #2152, #2153, #2196): Relam's "discard an event from hand"
      // with no event in it, a random pick with none to roll.
      if (!triggerCostPayable({ row, event, source: instance }, table)) continue;
      if (row.afterAbility !== undefined && !(instance && delayedOffered(log, at, instance.id, row.afterAbility, event))) continue;
      const usedOn =
        row.afterAbility !== undefined && instance && namesEventSubject(row)
          ? delayedTargetOf(table, log, at, instance.id, row)
          : undefined;
      if (row.afterAbility !== undefined && namesEventSubject(row) && !usedOn) continue;
      // A row of an event with no mission, such as `turnStarted`, reads the source's own slot (#2149): a mission row
      // tests "this mission".
      const missionIndex = eventMissionIndex(event) ?? slot;
      if (
        row.condition &&
        !row.condition.holds(viewOf(), {
          ...(missionIndex !== undefined ? { missionIndex } : {}),
          ...(instance ? { id: instance.id } : {}),
        })
      )
        continue;
      offers.push({
        target,
        row,
        event,
        source: instance,
        name: instance?.card ? cardDisplayName(instance.card) : row.title,
        ...(usedOn ? { usedOn } : {}),
      });
    }
  }
  return offers;
}

/** The personnel a random kill at 3.g (#2185, `randomAboutToFace`) may roll: the unstopped attempting personnel, by id. */
export function faceKillCandidatesOf(table: TableState): string[] {
  const { attempt } = table;
  if (!attempt) return [];
  return (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? []).flatMap((c) =>
    c.card?.type === 'personnel' && !c.stopped ? [c.id] : [],
  );
}

/**
 * The personnel Twist of Fate's "randomly select another of your personnel present to be killed instead" may roll
 * (#2617, `instead: 'killRandomPresent'`): the player's unstopped personnel in the away team or crew of `subjectId`,
 * never him. "a stopped personnel is not present" (`docs/ubiquitous-language.md` › "present with").
 */
export function insteadKillCandidatesOf(table: TableState, subjectId: string | undefined): string[] {
  const group = table.missions
    .flatMap((m) => [m.awayTeam, ...m.ships.map((sh) => sh.crew ?? [])])
    .find((cards) => cards.some((c) => c.id === subjectId));
  return (group ?? []).flatMap((c) =>
    c.id !== subjectId && c.card?.type === 'personnel' && !c.stopped && commanderInPlayOf(c) === 'player' ? [c.id] : [],
  );
}

/**
 * The personnel "one of your personnel present" may roll (#2960, Tolian Soran Renegade Scientist): the player's unstopped
 * personnel in the away team or crew of `sourceId`, the source among them, as the text says no "another". None when the
 * source is in no group.
 */
export function presentPersonnelOf(table: TableState, sourceId: string | undefined): string[] {
  const source = sourceId === undefined ? undefined : findInstanceAnywhere(table, sourceId)?.instance;
  const others = insteadKillCandidatesOf(table, sourceId);
  return source && sourceId !== undefined && !source.stopped && source.card?.type === 'personnel' ? [sourceId, ...others] : others;
}

/** The cards of the hand a random discard (#2083) may roll: every card but the interrupt `sourceId` itself. */
export const randomDiscardsOf = (table: TableState, sourceId: string | undefined): string[] =>
  table.hand.flatMap((c) => (c.id !== sourceId ? [c.id] : []));

/**
 * The cards a random step of an attempt ability's cost may roll (#2641, The Rite of Emergence's "discard two random cards
 * from hand"), by id: for a discard of a card of the hand, every card but the interrupt `sourceId` itself. None for any
 * other step, so an attempt ability with one is never paid.
 */
export const attemptRandomCandidatesOf = (table: TableState, step: CostStep, sourceId: string): string[] =>
  step.kind === 'discard' && step.of.kind === 'randomFromHand' ? randomDiscardsOf(table, sourceId) : [];

/**
 * The personnel a cost step `place` of `randomInvolved` may roll (#2196, Archer IV): the involved of an `aboutToFail` event
 * still in the attempting row. None for any other event.
 */
export function randomInvolvedOf(table: TableState, event: GameEvent): string[] {
  const attempt = table.attempt;
  if (event.kind !== 'aboutToFail' || !attempt) return [];
  const row = new Set((attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? []).map((c) => c.id));
  return event.involved.flatMap((c) => (c.id && row.has(c.id) ? [c.id] : []));
}

/**
 * The group a trigger's cost reads as present: that of the event's kind's module where it has one (#3257), such as the
 * crew of the moved ship of a `shipMoved` event (#2153), or the source's away team or crew of the result of a combat or an
 * engagement (#3069, `game/events/combat.ts`); the personnel facing the dilemma of an
 * `aboutToReturn` event (#2621), Essential Regrets' "your personnel … is facing a dilemma …, stop that personnel"; the
 * away team or crew facing the dilemma of an `aboutTo` event (#2617). None for any other event.
 */
export function triggerCostGroupOf(table: TableState, event: GameEvent, sourceId?: string): CardInstance[] | undefined {
  // A kind moved into a module (#3257) answers from its game half (`game/events/`).
  const moved = eventModuleOf(event.kind)?.costGroup;
  if (moved) return moved(table, event, sourceId);
  // A dilemma's pending action (#2617, Brutal Experiments' "an equipment present"): the away team or crew facing it.
  if (event.kind === 'aboutTo') {
    const attempt = table.attempt;
    return attempt ? (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? undefined) : undefined;
  }
  if (event.kind === 'aboutToReturn')
    return event.personnel.flatMap((c) => {
      const found = c.id ? findInstanceAnywhere(table, c.id)?.instance : undefined;
      return found ? [found] : [];
    });
  return undefined;
}

/**
 * The cards a random step of a trigger's cost may roll, by id: for a discard of a card of the hand, every card but the
 * source itself (#2083, `randomDiscardsOf`); for a personnel involved, the involved of the failing attempt
 * (#2196, `randomInvolvedOf`); for a kill of one facing the dilemma, the unstopped attempting personnel (#2397,
 * `faceKillCandidatesOf`). None for any other step.
 */
export function triggerRandomCandidatesOf(table: TableState, step: CostStep, sourceId: string | undefined, event: GameEvent): string[] {
  if (step.kind === 'discard' && step.of.kind === 'randomFromHand') return randomDiscardsOf(table, sourceId);
  if (step.kind === 'place' && step.of.kind === 'randomInvolved') return randomInvolvedOf(table, event);
  // Bridge Officer's Test's kill of a personnel present (#2397): one of the unstopped attempting personnel, Empok Nor's group.
  if (step.kind === 'kill' && step.of.kind === 'randomAboutToFace') return faceKillCandidatesOf(table);
  return [];
}

// The dilemmas of the core whose model adds to the cost of a prevent of a stop (#3289), each copy with its discard.
const stopCostsInCore = (table: TableState): { card: CardInstance; pick: HandPick }[] =>
  table.core.flatMap((card) => {
    const pick =
      card.card?.type === 'dilemma' && card.card.originalName ? modelOf(pileTitleOf(card.card.originalName))?.preventStopCost : undefined;
    return pick ? [{ card, pick }] : [];
  });

/** The names of the dilemmas that ask for the extra discard of `preventStopCostOf`, each once, for the words of its pick. */
export const preventStopCostNames = (table: TableState): string[] => [
  ...new Set(stopCostsInCore(table).map(({ card }) => cardDisplayName(card.card))),
];

/**
 * What the lasting effects of the bot's dilemmas in the player's core add to the use of `offer` (#3289, the pile model's
 * `preventStopCost`, Ki-ty-ha's "When a card you own is about to prevent your personnel from being stopped by a dilemma,
 * you must discard a card from hand to prevent that stop"): a discard from hand of one more card per copy in the core,
 * as one step, in a bot game only ("Every dilemma on the table of a bot game is the bot's", #3191). Only for a prevent
 * of a dilemma's pending stop, by a card the player owns: not of a kill, and not of a stop that an `instead` replaces,
 * "'Instead' dilemma effects do not prevent the effect they replace … Only the word 'prevent' will prevent a dilemma
 * effect" (Glossary › instead, p. 17). None for any other offer. The steps of every title that sets it are the same
 * untested discard, so their counts add up.
 */
export function preventStopCostOf(offer: Pick<TriggerOffer, 'row' | 'event' | 'source'>, table: TableState): CostStep[] {
  const { row, event, source } = offer;
  if (table.opponent !== 'bot' || !source || ownerOf(source) !== 'player') return [];
  if (event.kind !== 'aboutTo' || event.op !== 'stop' || !event.byDilemma) return [];
  if (responseOfRow(row).kind !== 'prevent' || row.instead) return [];
  const picks = stopCostsInCore(table).map(({ pick }) => pick);
  if (!picks.length) return [];
  const count = picks.reduce((n, p) => n + p.count, 0);
  return [{ kind: 'discard', of: { ...picks[0], count, text: count === 1 ? picks[0].text : 'a card' } }];
}

/**
 * The use cost of `offer` as the table reads it (#3289): the steps `preventStopCostOf` adds, first, then the row's own
 * `useCost`. The payment pays them in that order, so the extra discard and a discard of the row's own are two cards.
 */
export const triggerUseCostOf = (offer: Pick<TriggerOffer, 'row' | 'event' | 'source'>, table: TableState): Cost => [
  ...preventStopCostOf(offer, table),
  ...(offer.row.useCost ?? []),
];

// The cards of the hand the row's own cost `cost` takes, at the least (#3289): what the hand must hold on top of an
// extra discard of `preventStopCostOf`.
const handCardsTakenBy = (cost: Cost): number =>
  cost.reduce((n, step) => {
    if (step.kind === 'discard' && step.of.kind === 'fromHand') return n + step.of.count;
    if (step.kind === 'discard' && step.of.kind === 'randomFromHand') return n + 1;
    if (step.kind === 'discard' && step.of.kind === 'fromHandChoice')
      return n + Math.min(...step.of.options.map((o) => (o.drawDeckTop ? 0 : o.count)));
    if (step.kind === 'place' && step.of.kind === 'fromHand') return n + step.of.count;
    return n;
  }, 0);

/**
 * Whether the table can pay a trigger's use cost in full (#2341): the counts of its steps (`costPayable`). A cost read
 * from the personnel the use is for (#2621, `costAnchoredOnSubject`) is read for `subject`; with none named, it is
 * payable while some personnel the prevent may be for has the candidates (`preventableSubjectsOf`).
 */
export function triggerCostPayable(offer: Pick<TriggerOffer, 'row' | 'event' | 'source'>, table: TableState, subject?: string): boolean {
  const cost = offer.row.useCost ?? [];
  if (subject === undefined && costAnchoredOnSubject(cost)) return preventableSubjectsOf(offer, table).length > 0;
  return (
    costPayable(table, cost, offer.source?.id, {
      counts: {
        group: triggerCostGroupOf(table, offer.event, offer.source?.id),
        randomOf: (step) => triggerRandomCandidatesOf(table, step, offer.source?.id, offer.event),
      },
      ...(subject !== undefined ? { targetId: subject } : {}),
    }) &&
    leadingChoicePayable(offer.row, table, offer.source?.id ?? '') &&
    extraPayable(offer, table, cost)
  );
}

// The extra discard of `preventStopCostOf` (#3289) needs its own cards of the hand, apart from those the row's own cost
// `cost` takes and from the source, an interrupt played from the hand: "If you meet all the requirements and pay all the
// costs for taking an action, you may take that action" (Glossary › actions › Effects, p. 15).
const extraPayable = (offer: Pick<TriggerOffer, 'row' | 'event' | 'source'>, table: TableState, cost: Cost): boolean =>
  preventStopCostOf(offer, table).every(
    (step) => costCandidates(table, step, offer.source?.id ?? '').length >= costPickCount(step) + handCardsTakenBy(cost),
  );

// A row that leads with a `chooseOne` whose options have costs (#2567) offers only while one of its options is payable:
// with no option to choose, the use would do nothing.
const leadingChoicePayable = (row: TriggerRow, table: TableState, sourceId: string): boolean => {
  const first = triggerPlayerSteps(row)[0];
  if (first?.kind !== 'chooseOne' || !first.options.some((o) => o.cost?.length)) return true;
  return first.options.some((o) => chooseOnePayable(table, o, sourceId));
};

/**
 * The cards the pick step `step` of a trigger's cost may take: its candidates (`costCandidates`), with the group of
 * `triggerCostGroupOf`. For a step with options (#2152), those of the option `option`; for a step read from the
 * personnel the use is for (#2621), those of `subject`.
 */
export const triggerCostCandidates = (
  offer: Pick<TriggerOffer, 'event' | 'source'>,
  table: TableState,
  step: CostStep,
  option?: number,
  subject?: string,
): CardInstance[] =>
  costCandidates(table, step, offer.source?.id ?? '', triggerCostGroupOf(table, offer.event, offer.source?.id), option, subject);

/**
 * The personnel a `preventsOne`, `preventsUpTo` or `preventsEach` offer (#2082, #2083, #2499) may prevent its "about to" action for: each card of the action whose
 * event, narrowed to that card alone, still passes the row's filter. Revised Chakotay: each of the action's
 * personnel present with him. For a row that acts on the personnel its use names (#2600, `namesEventSubject`), each
 * unstopped personnel facing the dilemma of a `facingDilemma` event that passes the row's filter alone: Are You Brain
 * Dead?!'s "stop that personnel"; and each personnel a `killed` event killed that passes it alone (#2637), Shri-tal's
 * "that personnel's cost"; and each personnel a `dilemmaRevealed` event's random selections took that passes it alone (#2685),
 * Leap of Faith's "he or she"; and the card a `played` event played (#2950), Eleven of Eighteen's "that interrupt"; and each personnel involved in a `missionCompleted` event that passes it alone (#3276), Singular Purpose's "that named personnel". For a row whose steps read the selector `presentSubject` (#2869), of any event, each
 * unstopped personnel present with the source. Empty for an offer of any other event.
 */
export function preventableSubjectsOf(offer: Pick<TriggerOffer, 'row' | 'event' | 'source' | 'usedOn'>, table: TableState): string[] {
  const { event, row, source } = offer;
  // A delayed row (#2815) acts on the target of the use that set it up.
  if (offer.usedOn) return [offer.usedOn];
  const present = presentSubjectOf(row);
  if (present) {
    // George Primmin Starfleet Security (#2869): "name a unique personnel present", of any event, himself too: the
    // unstopped personnel present with the source (`presentWithSource`), the unique ones with `unique`.
    const view = tableViewOf(table);
    const self = source ? viewCardOf(source) : null;
    // Hoshi Sato Damaged Linguist (#2949): of the selector's `test`, "a non-Human present", read on the card's row.
    const passes = (id: string) => !present.test || downloadTakes({ test: present.test }, findInstanceAnywhere(table, id)?.instance.card);
    return personnel(view, { unstopped: true })
      .filter((p) => presentWithSource(view, self, p.id) && (!present.unique || p.unique) && passes(p.id))
      .map((p) => p.id);
  }
  if (event.kind === 'facingDilemma' && namesEventSubject(row)) {
    const context: TriggerContext = { view: tableViewOf(table), source: source ? viewCardOf(source) : null };
    return event.personnel.flatMap((c) => (c.id && eventPasses(row, { ...event, personnel: [c] }, context, source?.id) ? [c.id] : []));
  }
  if (event.kind === 'killed' && namesEventSubject(row)) {
    const context: TriggerContext = { view: tableViewOf(table), source: source ? viewCardOf(source) : null };
    return event.cards.flatMap((c) => (c.id && eventPasses(row, { ...event, cards: [c] }, context, source?.id) ? [c.id] : []));
  }
  if (event.kind === 'dilemmaRevealed' && namesEventSubject(row)) {
    // Leap of Faith (#2685): each personnel the dilemma randomly selected (`picks`, by instance id) whose event, with
    // that pick alone, passes the row's filter: "When your Kai, Prylar, or Vedek is randomly selected by a dilemma".
    const context: TriggerContext = { view: tableViewOf(table), source: source ? viewCardOf(source) : null };
    return [...new Set(event.picks.flat())].filter((id) => eventPasses(row, { ...event, picks: [[id]] }, context, source?.id));
  }
  if (event.kind === 'discarded' && namesEventSubject(row)) {
    // Four of Twelve Standardization Drone (#2958): "that card", each card of the discard its filter takes alone.
    const context: TriggerContext = { view: tableViewOf(table), source: source ? viewCardOf(source) : null };
    return (event.cards ?? []).flatMap((c) =>
      c.id && eventPasses(row, { ...event, cards: [c] } as GameEvent, context, source?.id) ? [c.id] : [],
    );
  }
  if (event.kind === 'missionCompleted' && namesEventSubject(row)) {
    // Singular Purpose (#3276): "that named personnel", each personnel involved in the completion whose event, with that
    // personnel alone involved, passes the row's filter.
    const context: TriggerContext = { view: tableViewOf(table), source: source ? viewCardOf(source) : null };
    return event.involved.filter((id) => eventPasses(row, { ...event, involved: [id] }, context, source?.id));
  }
  // A kind whose spec gives its subjects one by one (#3296): each whose narrowed event the row's filter takes. Eleven of
  // Eighteen Augmentation Drone (#2950): "that interrupt", the played card of a `played` event.
  const perSubject = namesEventSubject(row) ? eventPerSubject(event) : undefined;
  if (perSubject) {
    const context: TriggerContext = { view: tableViewOf(table), source: source ? viewCardOf(source) : null };
    return perSubject.flatMap((s) => (eventPasses(row, s.event, context, source?.id) ? [s.id] : []));
  }
  if (event.kind !== 'aboutTo') return [];
  const view = tableViewOf(table);
  const slot = source
    ? table.missions.findIndex((m) => [...m.awayTeam, ...m.ships.flatMap((sh) => [sh, ...(sh.crew ?? [])])].some((c) => c.id === source.id))
    : -1;
  const context: TriggerContext = {
    view,
    source: source ? viewCardOf(source) : null,
    ...(slot >= 0 ? { sourceSlot: view.missions[slot] } : {}),
  };
  const anchored = costAnchoredOnSubject(row.useCost ?? []);
  // A cost read from the personnel the use is for (#2621, Precautionary Measures' "stop one of your [E] personnel
  // present"): only a personnel whom the cost can be paid for. "If you meet all the requirements and pay all the costs
  // for taking an action, you may take that action" (Glossary › actions › Effects, p. 15).
  return event.cards.flatMap((c) =>
    c.id && eventPasses(row, { ...event, cards: [c] }, context, source?.id) && (!anchored || triggerCostPayable(offer, table, c.id))
      ? [c.id]
      : [],
  );
}

// The records of the offers taken, skipped or passed in `after`, and those a step declined (#3138).
const recordsIn = (after: RecordEntry[]): (TriggerTarget | undefined)[] =>
  after.flatMap((e) => [
    ...(e.kind === 'triggerUsed' || e.kind === 'triggerSkipped' ? [e.target] : e.kind === 'triggersPassed' ? e.targets : []),
    ...(Array.isArray(e.declined?.targets) ? e.declined.targets : []),
  ]);

// The index of the entry that opened the discard segment of the table's turn (#1946), whose end-of-turn offers stand
// through that segment, or -1 while the table is in another segment.
function discardEntryOf(log: RecordEntry[], table: TableState): number {
  if (table.segment !== 'discard') return -1;
  for (let i = log.length - 1; i >= 0; i--) {
    if (log[i].turn !== table.turn) return -1;
    if (entrySegment(log[i]) === 'discard' && (i === 0 || entrySegment(log[i - 1]) !== 'discard')) return i;
  }
  return -1;
}

/**
 * Whether the end of this turn would offer anything (#1946, #2188): the offers of a `turnEnding` event of the table's
 * turn, read as if the next entry opened the discard segment: a delayed kill set up this turn (#1835) whose card still
 * stands in its row's source place, a row opened at the end of the turn, a rule's offer such as the removal of damage at
 * a headquarters. The next-turn button then goes from orders to the discard segment, where they are offered, whatever
 * the hand; `gameReducer` and the page's button label both read it.
 */
export function endOfTurnOffered(state: { table: TableState; log: RecordEntry[] }): boolean {
  const { table } = state;
  const log = effectiveRecord(state.log);
  const event: GameEvent = { kind: 'turnEnding', turn: table.turn, step: STEP_OF_EVENT.turnEnding };
  let view: TableView | null = null;
  return eventOffers(table, log, log.length, event, windowAddressOf(event), [], () => (view ??= triggerViewOf(table, log))).length > 0;
}

/**
 * Whether the player may skip an offer (#2189). A mandatory clause of the end of the turn, "At the end of your turn,
 * … lose 5 points" with no "may", has no Skip: "Mandatory response actions do not [use the word 'may']" (Glossary ›
 * actions › Response actions, p. 15). It stands through the discard segment, the next-turn button warns while it does,
 * and the turn can still end. Every other offer keeps Skip, the mandatory ones of the start of the turn (#2149) and
 * the delayed kills (#1835) too, as before.
 */
export const offerSkippable = (offer: Pick<TriggerOffer, 'row' | 'event'>): boolean =>
  !(offer.event.kind === 'turnEnding' && offer.row.afterAbility === undefined && responseOfRow(offer.row).mandatory);

export { sameTriggerTarget };

/**
 * The trigger offers of the table (#1903): the rows that the events of the last action entry of the effective log
 * open (`gameEventsOf`), by the step of each event, through the abilities of the card definitions (`triggerRowsAt`,
 * #2005), whose source card stands in its place, whose filter and condition hold, and which have
 * no `triggerUsed` or `triggerSkipped` record for that event and source (nor, for a row with a `limit`, as many uses of
 * that card's row this turn, #1834). Any other action ends the offers of the entry before it; a trigger taken or skipped,
 * and the steps and corrections addressed to the action, do not. The end-of-turn offers (`turnEnding`, #1946) of the
 * entry that opened the discard segment stand through that segment, after them, until the turn ends. The offers wait,
 * and list none, while a "when you play" effect or an order is pending (`effectSubjectOf`). While a card resolves,
 * they are the offers of its play alone (#2596, `playOffersOf`), before its text. In the order of the events, then of
 * the registry, then of the cards.
 */
export function pendingTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  // A row that joins a ship to an engagement (#2726) is offered only while a ship may join: "With none, neither card is
  // offered." Once the engagement has its result, none may. A row that adds to "your total Strength" (#2655) is offered
  // only in a combat that totals Strength.
  return offersOf(state).filter((offer) =>
    triggerPlayerSteps(offer.row).every((st) =>
      st.kind === 'join'
        ? joinCandidatesOf(state.table, st, offer.source?.id).length > 0
        : st.kind === 'preventEngagement'
          ? !!joinableEngagementOf(state.table)
          : st.kind !== 'modify' || st.of.kind !== 'combatTotal' || !!strengthCombatOf(state.table),
    ),
  );
}

// The entry whose events answer while the effect `subject` waits for its next stage (#2726): an engagement's begin,
// "When an engagement … begins", from its begin until its result, so a ship may join it. Null for any other stage.
function engagementBeganWindowOf(table: TableState, subject: EffectSubject): number | null {
  if (subject.kind !== 'order' && subject.kind !== 'trigger') return null;
  const lead = subject.stage.lead;
  if (lead.kind !== 'combat' || !lead.engagement || lead.stage !== 'result') return null;
  const engagement = joinableEngagementOf(table);
  return engagement?.of === subject.kind && engagement.held === undefined ? subject.pending.entry : null;
}

function offersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  const { table } = state;
  // A combat in progress waits for its result (#2655): its "When … is in combat" offers stand over the effect that began
  // it, as an engagement's begin does (#2726). They do while a card resolves too (#2738): an interrupt's order, Silent
  // Strike's, stays in the resolving zone while it runs.
  const subject = effectSubjectOf(state);
  const engagementBegan = subject ? engagementBeganWindowOf(table, subject) : null;
  if (subject && engagementBegan === null) {
    const lead = subject.stage.lead;
    return lead.kind === 'combat' && lead.stage === 'result' ? inCombatTriggersOf(state) : [];
  }
  // While a card resolves, only the responses to its play are offered (#2596), and they wait while one resolves.
  if (table.resolving.length && engagementBegan === null) return playOffersOf(state);
  const log = effectiveRecord(state.log);
  const index = lastActionEntry(log);
  const discard = discardEntryOf(log, table);
  let view: TableView | null = null;
  const viewOf = () => (view ??= triggerViewOf(table, log));
  const offers: TriggerOffer[] = [];
  const offersAt = (at: number, only?: GameEvent['kind']) => {
    const after = log.slice(at + 1);
    // A dilemma's entry, then the stops, kills and brigs of its continuations (#2166), which follow it. An order's entry,
    // then the events of its stages in entries of their own (#2651), a combat's result among them: they stand once the
    // order's effect is done.
    const events = [
      ...gameEventsOf(log[at], table, log[at - 1]),
      ...(log[at].kind === 'dilemmaResolved'
        ? after.flatMap((e) => (e.kind === 'dilemmaContinued' && e.target === at ? continuedEventsOf(table, e) : []))
        : []),
      ...after.flatMap((e, i) => {
        if (e.kind === 'orderEffect' && e.target === at) return gameEventsOf(e, table, log[at + i]);
        // The downloads of the effects that follow the action (#2863): a played card's stages, or a trigger's, and their
        // discards of the top of the draw deck (#2958, Four of Twelve Standardization Drone, Tajor). Only these kinds; the
        // other events of these entries open no row yet. In the order of the log, so a later entry never moves the index
        // an offer already holds.
        return EFFECT_ENTRIES.includes(e.kind)
          ? gameEventsOf(e, table, log[at + i]).filter(
              (g) => g.kind === 'downloaded' || (g.kind === 'discarded' && g.from === 'drawDeckTop'),
            )
          : [];
      }),
    ];
    const records = recordsIn(after);
    // "If a card, action, or effect is prevented, no further response actions to that card, action, or effect may be
    // taken" (#2006): a prevent used on an event of this entry ends the event's other offers.
    const prevents = (e: RecordEntry): boolean => {
      if (e.kind !== 'triggerUsed' || e.target.entry !== at) return false;
      const row = triggerRowsOf(e.card)[e.target.row];
      return !!row && responseOfRow(row).kind === 'prevent';
    };
    const prevented = new Set(after.flatMap((e) => (prevents(e) && e.kind === 'triggerUsed' ? [eventAddressKey(e.target.event)] : [])));
    const addresses = eventAddressesOf(events);
    events.forEach((event, k) => {
      if (only && event.kind !== only) return;
      if (prevented.has(eventAddressKey(addresses[k]))) return;
      // One effect that gives a card several skills (#2956, Torture's) gives a `skillGained` for each. A row that may be
      // used once and hears any of them is offered on the first alone, so one Skip ends it.
      const gainedMore =
        event.kind === 'skillGained' &&
        events
          .slice(0, k)
          .some((e) => e.kind === 'skillGained' && e.cards.some((c) => event.cards.some((d) => d.id === c.id && d.name === c.name)));
      offers.push(
        ...eventOffers(table, log, at, event, addresses[k], records, viewOf).filter(
          ({ row }) => !(gainedMore && row.limit?.times === 1 && row.event.where === undefined),
        ),
      );
    });
  };
  if (engagementBegan !== null) {
    offersAt(engagementBegan, 'engagementBegan');
    return offers;
  }
  if (discard >= 0 && discard !== index) offersAt(discard, 'turnEnding');
  if (index >= 0) offersAt(index);
  // "1.b … triggers process" before 2.a: the 2.a offers stand once no 1.b offer of the attempt's start is left (#2151).
  const aboutToDraw = aboutToDrawTriggersOf(state);
  if (aboutToDraw.length && !offers.some((o) => o.event.kind === 'attemptStarted' && o.target.entry === aboutToDraw[0].target.entry))
    offers.push(...aboutToDraw);
  // Step 2.c of a solo attempt (#2657), after 2.a: once no 2.a offer stands, and no other offer of the entry it stands at.
  const drawn = drawnDilemmasTriggersOf(state);
  if (drawn.length && !offers.some((o) => o.event.kind === 'aboutToDrawDilemmas' || o.target.entry === drawn[0].target.entry))
    offers.push(...drawn);
  // Step 3.b (#2186), while the top card of the stack is face down: once no other offer of the entry it stands at is left.
  const aboutToReveal = aboutToRevealTriggersOf(state);
  if (aboutToReveal.length && !offers.some((o) => o.target.entry === aboutToReveal[0].target.entry)) offers.push(...aboutToReveal);
  // "d. "When . . . reveal" triggers process" before 3.g (#2185): the 3.g offers stand once no other offer of the flip
  // is left, and the "about to" offers of the dilemma's first action (3.i) and its overcome once no 3.g offer is.
  const aboutToFace = aboutToFaceTriggersOf(state);
  if (aboutToFace.length) {
    if (!offers.some((o) => o.target.entry === aboutToFace[0].target.entry)) offers.push(...aboutToFace);
    return offers;
  }
  offers.push(...aboutToTriggersOf(state));
  offers.push(...aboutToOvercomeTriggersOf(state));
  offers.push(...aboutToReturnTriggersOf(state));
  offers.push(...aboutToFailTriggersOf(state));
  // Step 5.b (#2672), the stack empty: once no other offer of the entry it stands at is left.
  const checking = checkingRequirementsTriggersOf(state);
  if (checking.length && !offers.some((o) => o.target.entry === checking[0].target.entry)) offers.push(...checking);
  return offers;
}

/**
 * The responses to the play of the top resolving card (#2596): the offers of the `played` event of that card, at the
 * entry of its play (`resolvingPlayEntryOf`), less those taken, skipped or passed since, and none once a prevent was
 * used on it. "'Prevent' response actions are taken after costs are paid, but before any other response action can be
 * taken." (Glossary › actions › Response actions, p. 15) They stand however many entries follow, a skip or the records
 * of a response interrupt that has resolved, until none is left: its text resolves only then (Glossary › playing a
 * card, steps 4–9, p. 18). Over an interrupt a trigger drives, a row whose use would start a trigger in progress of its
 * own is offered only when it plays its interrupt on top (#2675): the trigger beneath then waits on its card's record.
 * None when the top card's play has no entry.
 */
export function playOffersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  const { table } = state;
  const top = resolvingTop(table);
  const at = resolvingPlayEntryOf(table);
  const log = effectiveRecord(state.log);
  if (!top || at === undefined || !log[at]) return [];
  const after = log.slice(at + 1);
  const records = recordsIn(after);
  if (after.some((e) => e.kind === 'triggerUsed' && e.target.entry === at && preventsPlay(e))) return [];
  let view: TableView | null = null;
  const viewOf = () => (view ??= triggerViewOf(table, log));
  const triggerDriven = resolvingTopRecord(table)?.driver?.kind === 'trigger';
  const events = gameEventsOf(log[at], table, log[at - 1]);
  const addresses = eventAddressesOf(events);
  return events.flatMap((event, k) =>
    event.kind === 'played' && event.place === 'resolving' && (event.card.id === undefined || event.card.id === top.id)
      ? eventOffers(table, log, at, event, addresses[k], records, viewOf).filter(
          (o) => !triggerDriven || !triggerPlayerSteps(o.row).length || playsIntoResolving(o),
        )
      : [],
  );
}

// Whether the use of `offer` plays its interrupt into the resolving zone (#2595, `triggerUseState`): a row of the hand
// whose cost neither reveals it nor moves it (Dessert Disaster's discard of itself). Its trigger in progress then goes
// on top of the one beneath, which waits on its card's record (#2675, `withEffectHeld`).
const playsIntoResolving = (offer: TriggerOffer): boolean =>
  offer.row.source === 'hand' &&
  !!offer.source &&
  !(offer.row.useCost ?? []).some((st) => st.kind === 'reveal' || ('of' in st && st.of?.kind === 'thisCard'));

// Whether a `triggerUsed` entry used a prevent row (#2006).
const preventsPlay = (e: Extract<RecordEntry, { kind: 'triggerUsed' }>): boolean => {
  const row = triggerRowsOf(e.card)[e.target.row];
  return !!row && responseOfRow(row).kind === 'prevent';
};

/** Whether a response was taken to the play of the top resolving card (#2596): Cancel is refused then, Undo takes it back. */
export function playAnswered(state: { table: TableState; log: RecordEntry[] }): boolean {
  const at = resolvingPlayEntryOf(state.table);
  return at !== undefined && state.log.slice(at + 1).some((e) => e.kind === 'triggerUsed' && e.target.entry === at);
}

/**
 * The "When … about to face … dilemma" offers of step 3.g (#2185), `aboutToFaceEventOf`, whatever 3.d offers stand:
 * `pendingTriggersOf` lists them once those are gone. The step has no log entry of its own, so its offers stand at the
 * flip that revealed the dilemma, addressed by its own kind (#3260), and the uses, skips and effect steps
 * follow that entry. The first action of the dilemma's Resolve ends them: it declines the optional ones (#3138), and
 * waits while a mandatory one stands (`stepHeldBy`). None for a dilemma that is never faced: prevented whole at 3.d (`revealedPreventionOf`), returned to the
 * dilemma pile (`revealedDilemmaReturnOf`), or overcome by the cost check of 3.f. Empty with no 3.g row, which reads
 * nothing.
 */
export function aboutToFaceTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('dilemma.aboutToFace', 'aboutToFaceDilemma').length) return [];
  const { table } = state;
  const log = effectiveRecord(state.log);
  const event = aboutToFaceEventOf(table, log);
  if (!event) return [];
  // A fixture's reveal (`?fixture=bot-about-to-face`), which no flip entry logged, stands at the end of the log, as a
  // moment of `facingDilemmaTriggersOf` does; the once-per-dilemma limit then ends its offers.
  const flip = log.findLastIndex((e) => e.kind === 'flip');
  const at = flip >= 0 ? flip : log.length;
  let view: TableView | null = null;
  const offers = eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event),
    recordsIn(log.slice(at + 1)),
    () => (view ??= tableViewOf(table)),
  );
  if (!offers.length || revealedPreventionOf(state) || revealedDilemmaReturnOf(table)) return [];
  const resolve = botResolveOf(table);
  return resolve.resolvable && resolve.overcome ? [] : offers;
}

/**
 * The "When a dilemma is about to be revealed" offers of step 3.b (#2186), `aboutToRevealEventOf`, while the top card of
 * a bot attempt's stack is face down: "b. "When . . . dilemma . . . about to (be) reveal(ed)" triggers process. c.
 * Opponent reveals the top card of the dilemma stack to Active Player." (Rulebook v4, Glossary › attempting missions,
 * p. 16). The step has no log entry of its own, so its offers stand at the last action entry, the one that left the
 * card on top (the bot's Start, or the Resolve of the dilemma before it), addressed by its own kind (#3260); the
 * uses, skips and effect steps follow that entry. Each use made there begins a new round of the event (the `n` of its
 * address goes up by one), as the card on top may be another one after it: Sisko's moves it to the bottom of the stack and
 * Picard's shuffles the stack. Each row is usable once per dilemma (`ONCE_PER_DILEMMA`, by the face-down card's id).
 * The `flip` of Reveal ends them, so a press of Reveal declines them. Empty with no 3.b row, which reads nothing.
 */
export function aboutToRevealTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('dilemma.aboutToReveal', 'aboutToRevealDilemma').length) return [];
  const { table } = state;
  const event = aboutToRevealEventOf(table);
  if (!event) return [];
  const log = effectiveRecord(state.log);
  // A table dealt with no action entry (a fixture) stands at the entry its first use or skip addressed, else at the end
  // of the log, with the whole log after it.
  const last = log.findLastIndex((e) => followsEntry(e) === null);
  const addressed = last < 0 ? log.map((e) => followsEntry(e)?.entry).find((i) => i !== undefined) : undefined;
  const at = last >= 0 ? last : (addressed ?? log.length);
  const after = last >= 0 ? log.slice(at + 1) : log;
  const rounds = after.filter(
    (e) => e.kind === 'triggerUsed' && e.target.entry === at && e.target.event.kind === event.kind && e.dilemmaId !== undefined,
  ).length;
  let view: TableView | null = null;
  const offers = eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event, rounds),
    recordsIn(after),
    () => (view ??= triggerViewOf(table, log)),
  );
  // "If you do, cards you own cannot use their abilities when that dilemma is about to be revealed" (#2194): after a
  // use on this dilemma in this attempt of a row with the `cannotUseAbilities` step, only the bot's own rows stand.
  return event.dilemma.id !== undefined && aboutToRevealBanned(log, event.dilemma.id) ? offers.filter((o) => !o.source) : offers;
}

/**
 * The "When … checking … mission requirements" offers of step 5.b (#2672), `checkingRequirementsEventOf`, while the stack
 * of an attempt in `'face'` is empty: "b. "(When/While) . . . checking . . . mission requirements" triggers process and
 * may be used until the end of the mission attempt." (Rulebook v4, Glossary › attempting missions, p. 16). The step has
 * no log entry of its own, so its offers stand at the last action entry, the one that emptied the stack, addressed by
 * its own kind (#3260), and the uses, skips and effect steps follow that entry. Each use made there begins a new
 * round of the event (the `n` of its address goes up by one): "If the mission requirements change at any point during part 5,
 * return to the beginning of part 5" (5.d), so a second copy is offered again. A skip of a round declines it. Empty with
 * no 5.b row, which reads nothing.
 */
export function checkingRequirementsTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('attempt.checkingRequirements', 'checkingRequirements').length) return [];
  const { table } = state;
  const event = checkingRequirementsEventOf(table);
  if (!event) return [];
  const log = effectiveRecord(state.log);
  // A table dealt with no action entry (a fixture) stands at the end of the log, with the whole log after it.
  const last = log.findLastIndex((e) => followsEntry(e) === null);
  const at = last >= 0 ? last : log.length;
  const after = last >= 0 ? log.slice(at + 1) : log;
  const rounds = after.filter((e) => e.kind === 'triggerUsed' && e.target.entry === at && e.target.event.kind === event.kind).length;
  let view: TableView | null = null;
  return eventOffers(table, log, at, event, windowAddressOf(event, rounds), recordsIn(after), () => (view ??= triggerViewOf(table, log)));
}

/**
 * The "When your … personnel is in combat" offers (#2655), `inCombatEventOf`, while a combat a card's text began waits for
 * its result: the rows its "While" opens over the span `inCombat`. They stand at the last action entry, the use of the
 * effect that began the combat, addressed by its own kind and its round, as the 5.b offers do
 * (`checkingRequirementsTriggersOf`), and the uses, skips and effect steps follow that entry. Each use begins a new round
 * of the event, so another copy is offered again; a skip of a round declines it. The use plays its interrupt on top,
 * and the combat's effect waits for it (`effectSubjectOf`). A card that stays in play, I.K.S. Lukara's row (#3067), is
 * not offered again once its row was used in the window: "Any time the trigger is met, you may use the text one time."
 * (Glossary › actions › Response actions, p. 15), once each combat. Empty with no such row.
 */
export function inCombatTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('combat.inProgress', 'inCombat').length) return [];
  const { table } = state;
  const event = inCombatEventOf(table);
  if (!event) return [];
  const log = effectiveRecord(state.log);
  const last = log.findLastIndex((e) => followsEntry(e) === null);
  const at = last >= 0 ? last : log.length;
  const after = last >= 0 ? log.slice(at + 1) : log;
  const used = after.flatMap((e) =>
    e.kind === 'triggerUsed' && e.target.entry === at && e.target.event.kind === event.kind ? [e.target] : [],
  );
  let view: TableView | null = null;
  return eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event, used.length),
    recordsIn(after),
    () => (view ??= triggerViewOf(table, log)),
  ).filter((o) => !used.some((t) => t.source === o.target.source && t.row === o.target.row));
}

// Whether an attempt ability of the attempt in progress examined the dilemma `dilemmaId` with the 3.b ban (#2194), its
// `cannotUseAbilities` step (#2312), read from the log, so an undo and a reload agree.
function aboutToRevealBanned(log: RecordEntry[], dilemmaId: string): boolean {
  return log
    .slice(Math.max(0, attemptStartEntryOf(log)))
    .flatMap(attemptAbilityUsesOf)
    .some(
      (u) =>
        u.examinedTop === true &&
        u.dilemmaId === dilemmaId &&
        attemptAbilitiesOfTitle(u.card).some((a) => a.index === u.ability && bansAboutToReveal(a)),
    );
}

/**
 * The "When … about to fail a mission attempt" offers of the failing attempt (#2196), `aboutToFailEventOf`: the rows
 * opened at step `'attempt.aboutToFail'`, before the stop of 5.c. They stand at the `attemptFailing` entry that began
 * the fail, and the next Attempt done applies the fail, declining the optional ones (#3138); a mandatory one holds it. The response window puts a prevent first.
 */
export function aboutToFailTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('attempt.aboutToFail', 'aboutToFail').length) return [];
  const { table } = state;
  const event = aboutToFailEventOf(table);
  if (!event) return [];
  const log = effectiveRecord(state.log);
  const at = log.findLastIndex((e) => e.kind === 'attemptFailing');
  if (at < 0) return [];
  let view: TableView | null = null;
  return eventOffers(table, log, at, event, windowAddressOf(event), recordsIn(log.slice(at + 1)), () => (view ??= tableViewOf(table)));
}

// The entry that began the attempt in progress: its `attemptStarted`, or -1 (a fixture's attempt, which no entry began).
const attemptStartEntryOf = (log: RecordEntry[]): number =>
  log.findLastIndex((e) => e.kind === 'attemptStarted' || e.kind === 'botAttempt');

/**
 * The "When … about to draw dilemmas" offers of step 2.a (#2151), `aboutToDrawEventOf`, whatever 1.b offers stand:
 * `pendingTriggersOf` lists them once those are gone. The step has no log entry of its own, so its offers stand at
 * the entry that began the attempt, addressed by its own kind (#3260), and the uses, skips and effect steps
 * follow that entry. The first draw of the choice, or the bot's, ends them. Empty with no 2.a row, which reads nothing.
 */
export function aboutToDrawTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('attempt.aboutToDrawDilemmas', 'aboutToDrawDilemmas').length) return [];
  const { table } = state;
  const event = aboutToDrawEventOf(table);
  if (!event) return [];
  const log = effectiveRecord(state.log);
  const at = attemptStartEntryOf(log);
  if (at < 0) return [];
  let view: TableView | null = null;
  return eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event),
    recordsIn(log.slice(at + 1)),
    () => (view ??= triggerViewOf(table, log)),
  );
}

/**
 * The "When you have drawn dilemmas" offers of a solo attempt's step 2.c (#2657), `drawnDilemmasEventOf`, whatever 2.a
 * offers stand: `pendingTriggersOf` lists them once those are gone. The step has no log entry of its own, so its offers
 * stand at the entry that finished the draw, the last draw from the dilemma pile since the attempt began, or at the
 * attempt's start when the attempt drew none, addressed by its own kind (#3260). The
 * uses, skips and effect steps follow that entry. A move out of the dilemma hand (2.d) or the move to facing ends them.
 * Empty with no 2.c row, which reads nothing.
 */
export function drawnDilemmasTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('attempt.drawnDilemmas', 'dilemmasDrawn').length) return [];
  const { table } = state;
  const log = effectiveRecord(state.log);
  const event = drawnDilemmasEventOf(table, log);
  if (!event) return [];
  const start = attemptStartEntryOf(log);
  if (start < 0) return [];
  const draw = log.findLastIndex((e, i) => i > start && e.kind === 'draw' && e.from === 'dilemmaPile');
  const at = draw >= 0 ? draw : start;
  let view: TableView | null = null;
  return eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event),
    recordsIn(log.slice(at + 1)),
    () => (view ??= triggerViewOf(table, log)),
  );
}

/**
 * Whether the bot's Start splits (#2151): the table that the attempt's start alone would leave has a 2.a offer, or
 * (#2560) an offer of its start, 1.b. With none, the page dispatches today's single `botAttempt`. With one, it dispatches `start`, marked `botSplit`, and the
 * bot draws once the window is empty (`botDrawWaiting`), or when the player presses Bot draws, which declines the
 * optional offers that stand (#3138).
 */
export function botStartSplits(state: GameState, start: Extract<TableAction, { type: 'startAttempt' }>): boolean {
  // An offer of step 1.b (#2560, Alvera Tree Ritual's shuffle of the bot's pile) splits it too, so it resolves before
  // the bot draws at 2.b.
  const begins = triggerRowsAtStep('attempt.begins', 'attemptStarted').length > 0;
  if (!begins && !triggerRowsAtStep('attempt.aboutToDrawDilemmas', 'aboutToDrawDilemmas').length) return false;
  const started = gameReducer(state, { ...start, botSplit: true });
  if (started === state) return false;
  return aboutToDrawTriggersOf(started).length > 0 || (begins && pendingTriggersOf(started).some((o) => o.event.kind === 'attemptStarted'));
}

/**
 * Whether a bot game's attempt waits for the bot's draw (#2151): it is in the choice with nothing drawn, and no offer
 * of its start (1.b) or of step 2.a stands, nothing resolves and no effect is pending. The bot then draws
 * `attempt.draw` and searches with `attempt.spend`. With `declining` (#3138), an optional offer of those moments does not
 * hold it: the draw declines them, and only a mandatory one holds it (`stepHeldBy`).
 */
export function botDrawWaiting(state: { table: TableState; log: RecordEntry[] }, declining = false): boolean {
  if (!botDrawMoment(state)) return false;
  return declining ? !stepHeldBy(state, botDrawOffersOf) : !botDrawOffersOf(state).length;
}

/** The mandatory offer that holds the bot's draw (#3138), whose card the strip names, or null. */
export const botDrawHeldBy = (state: { table: TableState; log: RecordEntry[] }): TriggerOffer | null =>
  botDrawMoment(state) ? stepHeldBy(state, botDrawOffersOf) : null;

// A bot game's attempt in the choice with nothing drawn, while nothing resolves and no effect is pending.
function botDrawMoment(state: { table: TableState; log: RecordEntry[] }): boolean {
  const { attempt } = state.table;
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'choose' || attempt.drawn !== 0) return false;
  return !state.table.resolving.length && !effectSubjectOf(state);
}

/**
 * The offers of the pending play (#2057), `aboutToPlay`: the play's held `move` entry is the last action entry, so they
 * are its offers among `pendingTriggersOf`. None while no play is pending or no row listens.
 */
export function aboutToPlayTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!state.table.heldPlay || !triggerRowsAtStep('play.prevent', 'aboutToPlay').length) return [];
  return pendingTriggersOf(state).filter((o) => o.event.kind === 'aboutToPlay');
}

/**
 * The "When you spend 1 counter to draw a card" offers of the held counter draw (#2439), `aboutToDrawCard`: the held
 * `draw` entry gives the event, so they stand at that entry as any offer of the last action entry does. Empty with no
 * such row, which reads nothing.
 */
export function aboutToDrawCardTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!state.table.heldDraw || !triggerRowsAtStep('cards.aboutToDraw', 'aboutToDrawCard').length) return [];
  return pendingTriggersOf(state).filter((o) => o.event.kind === 'aboutToDrawCard');
}

/**
 * The prevents of a take of the cards `ids` from the discard pile into the hand (#2439), `aboutToTake`: for each card,
 * the first row opened at step `'cards.aboutToTake'` whose response is a prevent, whose source card stands in its place
 * and whose filter and condition pass on that card's event, with the name of its source card. Emanations' "When any
 * player is about to take an event or interrupt from his or her discard pile into hand, prevent that and place it on
 * the bottom of its owner's deck." The take verb applies them itself, as a take runs inside an effect, where no offer
 * stands (`pendingTriggersOf` lists none while an effect is pending), so such a prevent has no Skip: the owner's decision
 * on #2439. Empty with no such row, which reads nothing.
 */
export function aboutToTakePreventsOf(table: TableState, ids: readonly string[]): { id: string; row: TriggerRow; by: string }[] {
  const rows = triggerRowsAtStep('cards.aboutToTake', 'aboutToTake').filter((r) => responseOfRow(r).kind === 'prevent');
  if (!rows.length) return [];
  let view: TableView | null = null;
  const viewOf = () => (view ??= tableViewOf(table));
  return ids.flatMap((id) => {
    const card = table.discard.find((c) => c.id === id);
    if (!card) return [];
    const event: GameEvent = {
      kind: 'aboutToTake',
      cards: [{ id, name: cardDisplayName(card.card) }],
      types: [String(card.card?.type ?? '').toLowerCase()],
      from: 'discardPile',
      to: 'hand',
      step: STEP_OF_EVENT.aboutToTake,
    };
    for (const row of rows) {
      for (const { instance, slot } of sourcesOf(row, event, table)) {
        const context: TriggerContext = {
          view: viewOf(),
          source: instance ? viewCardOf(instance) : null,
          ...(slot !== undefined ? { sourceSlot: viewOf().missions[slot] } : {}),
        };
        if (!eventPasses(row, event, context, instance?.id)) continue;
        if (row.condition && !row.condition.holds(viewOf(), instance ? { id: instance.id } : {})) continue;
        return [{ id, row, by: instance?.card ? cardDisplayName(instance.card) : row.title }];
      }
    }
    return [];
  });
}

/**
 * The "When … is about to be …" offers of the pending action of the revealed dilemma (#2076), `aboutToEventOf`: the
 * rows opened at step `'dilemma.action'` for an `aboutTo` event. An offer has no log entry of its own to stand at, so
 * its address is the dilemma's entry in progress, or the flip that revealed the dilemma before its first action, with
 * the action's index in the dilemma's list (`TriggerTarget.action`). `pendingTriggersOf` lists them after the others,
 * and the response window puts a prevent first. The stepped Resolve's stop predicate (`botResolveStepOf`) reads them
 * on the table each action of the press leaves, with the log of before the press. Empty with no such row, which reads
 * no Resolve at all.
 */
export function aboutToTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('dilemma.action', 'aboutTo').length) return [];
  const { table } = state;
  const log = effectiveRecord(state.log);
  const event = aboutToEventOf(table, revealedPreventionOf(state)?.by ?? null);
  if (!event || event.kind !== 'aboutTo') return [];
  const progress = log.findLastIndex((e) => e.kind === 'dilemmaResolved' && !!e.progress && e.dilemmaId === event.dilemma.id);
  const at = progress >= 0 ? progress : log.findLastIndex((e) => e.kind === 'flip');
  if (at < 0) return [];
  let view: TableView | null = null;
  return eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event),
    recordsIn(log.slice(at + 1)),
    () => (view ??= triggerViewOf(table, log)),
    event.action,
  );
}

/**
 * The "When … about to be overcome" offers of the faced dilemma (#2170, part C of #2087), `aboutToOvercomeEventOf`: the
 * rows opened at step `'dilemma.aboutToOvercome'`. As the "about to" offers of an action (`aboutToTriggersOf`), they
 * have no log entry of their own: they stand at the dilemma's entry in progress, or the flip that revealed it, with the
 * overcome's index in the dilemma's list (`TriggerTarget.action`; 0 in a solo game). In a bot game the stepped Resolve
 * stops before the overcome while one stands (`botResolveStepOf`), and the press declines it; in a solo game the offer
 * stands until the player moves the dilemma. Empty with no such row, which reads no Resolve at all.
 */
export function aboutToOvercomeTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('dilemma.aboutToOvercome', 'aboutToOvercome').length) return [];
  const { table } = state;
  const event = aboutToOvercomeEventOf(table, revealedPreventionOf(state)?.by ?? null);
  if (!event || event.kind !== 'aboutToOvercome') return [];
  const log = effectiveRecord(state.log);
  const progress = log.findLastIndex((e) => e.kind === 'dilemmaResolved' && !!e.progress && e.dilemmaId === event.dilemma.id);
  const at = progress >= 0 ? progress : log.findLastIndex((e) => e.kind === 'flip');
  if (at < 0) return [];
  let view: TableView | null = null;
  return eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event),
    recordsIn(log.slice(at + 1)),
    () => (view ??= triggerViewOf(table, log)),
    event.action,
  );
}

/**
 * The "When … about to be returned" offers of the faced dilemma (#2491), `aboutToReturnEventOf`: the rows opened at step
 * `'dilemma.aboutToReturn'`, standing as the "about to be overcome" offers do (`aboutToOvercomeTriggersOf`), with the
 * return's index in the dilemma's list. The stepped Resolve stops before the return while one stands
 * (`botResolveStepOf`), and the press declines it. Empty with no such row, which reads no Resolve at all.
 */
export function aboutToReturnTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  if (!triggerRowsAtStep('dilemma.aboutToReturn', 'aboutToReturn').length) return [];
  const { table } = state;
  const event = aboutToReturnEventOf(table, revealedPreventionOf(state)?.by ?? null);
  if (!event || event.kind !== 'aboutToReturn') return [];
  const log = effectiveRecord(state.log);
  const progress = log.findLastIndex((e) => e.kind === 'dilemmaResolved' && !!e.progress && e.dilemmaId === event.dilemma.id);
  const at = progress >= 0 ? progress : log.findLastIndex((e) => e.kind === 'flip');
  if (at < 0) return [];
  let view: TableView | null = null;
  return eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event),
    recordsIn(log.slice(at + 1)),
    () => (view ??= triggerViewOf(table, log)),
    event.action,
  );
}

/**
 * The "When … facing a dilemma" offers the table would stand at as a moment of its faced dilemma (#2075): the
 * offers of `facingDilemmaEventOf` at the dilemma's entry in progress, where the log holds one, as `pendingTriggersOf`
 * lists them there, and otherwise at the entry the next press writes. The stepped Resolve's stop predicate
 * (`botResolveStepOf`) reads it on the table each action of the press leaves, with the log of before the press. Empty
 * when the table faces no dilemma.
 */
export function facingDilemmaTriggersOf(state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] {
  const { table } = state;
  const event = facingDilemmaEventOf(table);
  if (!event || event.kind !== 'facingDilemma') return [];
  const log = effectiveRecord(state.log);
  const progress = log.findLastIndex((e) => e.kind === 'dilemmaResolved' && !!e.progress && e.dilemmaId === event.dilemma.id);
  const at = progress >= 0 ? progress : log.length;
  let view: TableView | null = null;
  return eventOffers(
    table,
    log,
    at,
    event,
    windowAddressOf(event),
    recordsIn(log.slice(at + 1)),
    () => (view ??= triggerViewOf(table, log)),
  );
}

/** The response window of the standing offers (#2006, `responseWindow.ts`): the offers the player may take now. */
export const triggerWindowOf = (state: { table: TableState; log: RecordEntry[] }): ResponseWindow | null =>
  responseWindowOf(pendingTriggersOf(state));

/**
 * The mandatory offer that holds a step while the offers `offersOf` reads stand (#3138), or null. An optional offer never
 * holds the next step: the step declines the optional offers of the window, as Pass does (`declinedStepState`). A
 * mandatory one does, the first of a window with no Pass, and the page names it: "Resolve <card> first".
 */
export function stepHeldBy(
  state: { table: TableState; log: RecordEntry[] },
  offersOf: (state: { table: TableState; log: RecordEntry[] }) => TriggerOffer[],
): TriggerOffer | null {
  if (!offersOf(state).length) return null;
  const window = triggerWindowOf(state);
  return window && !window.pass.length ? (window.offers[0] ?? null) : null;
}

/** The offers of the moment before the bot draws (#2151): its start's (1.b) and step 2.a's. */
export const botDrawOffersOf = (state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] =>
  pendingTriggersOf(state).filter((o) => o.event.kind === 'attemptStarted' || o.event.kind === 'aboutToDrawDilemmas');

/** The offers that stand before the next action of the revealed dilemma's Resolve (#3138): 3.g, or an "about to" one. */
export const botResolveOffersOf = (state: { table: TableState; log: RecordEntry[] }): TriggerOffer[] => [
  ...aboutToFaceTriggersOf(state),
  ...aboutToTriggersOf(state),
  ...aboutToOvercomeTriggersOf(state),
  ...aboutToReturnTriggersOf(state),
];

/** Whether the offer at `target` is in the window now, the one offer a use or a skip may address. */
export const offerInWindow = (state: { table: TableState; log: RecordEntry[] }, target: TriggerTarget): TriggerOffer | undefined =>
  triggerWindowOf(state)?.offers.find((o) => sameTriggerTarget(o.target, target));

/**
 * The row that returns the revealed dilemma of a bot attempt to its owner's dilemma pile (#1789,
 * `returnsRevealedDilemma`), and its source card, or null: the first mandatory row opened at `dilemma.revealed` whose
 * source stands in its place and whose filter and condition hold for the face-up top card of the stack. Such a row is
 * no offer chip (`onRevealedCard`): the bot's Resolve reads it (`botResolveOf`), with no effect from the dilemma. Null
 * outside a bot game's `'face'`, or with no face-up top card.
 */
export function revealedDilemmaReturnOf(table: TableState): { row: TriggerRow; source: CardInstance } | null {
  const { attempt } = table;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'face' || !top || top.face !== 'up') return null;
  const event = dilemmaRevealedEventOf(table, top, []);
  let view: TableView | null = null;
  const viewOf = () => (view ??= tableViewOf(table));
  for (const row of triggerRowsAtStep('dilemma.revealed', 'dilemmaRevealed')) {
    if (!returnsRevealedDilemma(row) || !responseOfRow(row).mandatory) continue;
    for (const { instance, slot } of sourcesOf(row, event, table)) {
      if (!instance) continue;
      const context: TriggerContext = {
        view: viewOf(),
        source: viewCardOf(instance),
        ...(slot !== undefined ? { sourceSlot: viewOf().missions[slot] } : {}),
      };
      if (!eventPasses(row, event, context, instance.id)) continue;
      if (row.condition && !row.condition.holds(viewOf(), { missionIndex: attempt.missionIndex, id: instance.id })) continue;
      return { row, source: instance };
    }
  }
  return null;
}

/**
 * Whether a row prevents a whole revealed dilemma (#2140, `preventRevealed`): a "prevent" response to a
 * `dilemmaRevealed` event. The "about to" prevents (#2082) wait for an `aboutTo` event instead.
 */
export const preventsRevealedDilemma = (row: TriggerRow): boolean =>
  row.event.kind === 'dilemmaRevealed' && responseOfRow(row).kind === 'prevent';

/** The name the preview and the log give the source of a whole dilemma's prevention (#2140): its printed card title. */
export const preventerOf = (instance: CardInstance | null, row: TriggerRow): string =>
  instance?.card ? rowPrintedCardTitleOf(instance.card) : row.title;

// The ability key of a whole dilemma's prevent in a save from before #2140, whose `dilemmaResolved` entry with
// `prevented` and the mission's name in `went` was the use.
const legacyPreventKey = (instance: CardInstance) => ({
  kind: 'prevent' as const,
  mission: instance.card ? cardDisplayName(instance.card) : '',
  prevented: instance.card ? rowPrintedCardTitleOf(instance.card) : '',
});

/** The prevention of the revealed dilemma: the name of its source, and the standing mandatory offer it comes from. */
export interface RevealedPrevention {
  by: string;
  /** The mandatory offer the Resolve takes, or null when a use already recorded the prevention. */
  offer: TriggerOffer | null;
}

/**
 * What prevents and overcomes the revealed top card of a bot attempt's stack (#2140), or null, from, in order: the use
 * of a whole-dilemma prevent offer (`RevealSnapshot.preventedBy`); a mandatory one that stands, at the flip that
 * revealed it, neither used nor skipped, its limit not reached, which the bot's Resolve counts as taken (the owner's
 * decision on #2101). An optional ("may") offer prevents only once used. Null
 * outside a bot game's `'face'`, with no face-up top card, or once the snapshot is resolved. The botResolve functions
 * of `attempt.ts`, `aboutToEventOf` and the page take its `by` as their `prevented`, and nothing else names it.
 *
 * It reads only the `dilemmaRevealed` offers of the flip, never `pendingTriggersOf`, which calls it through
 * `aboutToTriggersOf`.
 */
export function revealedPreventionOf(state: { table: TableState; log: RecordEntry[] }): RevealedPrevention | null {
  const { table } = state;
  const { attempt } = table;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'face' || !top || top.face !== 'up') return null;
  const snapshot = attempt.revealSnapshot;
  if (!snapshot || snapshot.dilemmaId !== top.id || snapshot.resolved) return null;
  if (typeof snapshot.preventedBy === 'string') return { by: snapshot.preventedBy, offer: null };
  const log = effectiveRecord(state.log);
  const offer = standingRevealedPreventOf(table, log, top);
  return offer ? { by: preventerOf(offer.source, offer.row), offer } : null;
}

/** The name of what prevents and overcomes the revealed dilemma (`revealedPreventionOf`), or null. */
export const dilemmaPreventionOf = (state: { table: TableState; log: RecordEntry[] }): string | null =>
  revealedPreventionOf(state)?.by ?? null;

// The first mandatory whole-dilemma prevent offer of the reveal of `top` that stands: at the last flip of the log, when
// it revealed `top`, with the records after it; with no flip in the log (a table dealt with none), at the end of it.
function standingRevealedPreventOf(table: TableState, log: RecordEntry[], top: CardInstance): TriggerOffer | null {
  const flip = log.findLastIndex((e) => e.kind === 'flip');
  let at = log.length;
  let event: GameEvent = { ...dilemmaRevealedEventOf(table, top, []), step: STEP_OF_EVENT.dilemmaRevealed };
  let address = windowAddressOf(event);
  if (flip >= 0) {
    const events = gameEventsOf(log[flip], table, log[flip - 1]);
    const k = events.findIndex((e) => e.kind === 'dilemmaRevealed' && e.dilemma.id === top.id);
    if (k < 0) return null;
    at = flip;
    event = events[k];
    address = eventAddressesOf(events)[k];
  }
  let view: TableView | null = null;
  const offers = eventOffers(table, log, at, event, address, recordsIn(log.slice(at + 1)), () => (view ??= triggerViewOf(table, log)));
  return offers.find((o) => preventsRevealedDilemma(o.row) && responseOfRow(o.row).mandatory) ?? null;
}
