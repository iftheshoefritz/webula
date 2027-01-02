// The facts of the game read from the record (#2218): the charges, the turn's counters and limits, the
// pending discounts, the turn's plays and missions, and the uses of an ability. Each reads
// `effectiveRecord`, the entries with the charge corrections and the cancelled plays applied, so an
// undo, a redo and a reload give the same facts. `entries.ts` describes the record.

import { TableState } from '../../tableReducer';
import { withinUseLimit, type UseLimit } from '../../../../../lib/useLimit';
import { cardTitleOf } from '../../../../../lib/cardTitle';
import { botDeckRowsOf } from '../../../../../lib/triggers';
import { isCostUse, isCountedChoice, isDownloadChoice } from '../../../../../lib/costModels/model';
import type {
  CostSource,
  CostTurnPlay,
  CostUse,
  LimitCap,
  LimitGrant,
  PendingDiscount,
  TurnLimitChoice,
} from '../../../../../lib/costModels/model';
import { cappedLimit, limitCapsOf, limitGrantsOf, pendingDiscountOf, turnChoicesOf } from '../../../../../lib/costModels/registry';
import { costFactsOf } from '../../costFacts';
import type { TurnMissionFacts } from '../../../../../lib/tableView';
import {
  type AttemptAbilityUse,
  type ChargeTarget,
  type DilemmaResolvedFields,
  type NestedAttemptAbilityUse,
  type RecordCard,
  type RecordEntry,
  type RecordMove,
  type PlayEffectRecord,
  type TriggerTarget,
  type TriggerUse,
  downloadedCards,
  entrySegment,
  isBotDeckUse,
  isIndex,
  isNestedAbilityUse,
  isNestedTriggerUse,
  isPlayEffectRecord,
  isRevealedCard,
  isUsedCard,
  missionSpendRecords,
  placedSpendOf,
  moveCosts,
  moveEffects,
  moveSources,
  sameTarget,
} from './entries';
import { missionName } from './entryFor';

/**
 * Takes one of the plays from the discard pile as if in hand (#2912) that the play at `origin` opened off `open`, and the
 * whole of it with its last one.
 */
export function spendPlayAsIfInHand(open: PendingDiscount[], origin: ChargeTarget): void {
  const i = open.findIndex((d) => d.fromDiscardPile && sameTarget(d.origin, origin));
  if (i < 0) return;
  const left = open[i].fromDiscardPile!.left - 1;
  if (left > 0) open[i] = { ...open[i], ...playsAsIfInHand(open[i].testText ?? 'cards', left) };
  else open.splice(i, 1);
}

// The words and the count of the plays from the discard pile left (#2912): "up to 2 Klingon personnel from your discard pile".
const playsAsIfInHand = (testText: string, left: number): Pick<PendingDiscount, 'label' | 'fromDiscardPile' | 'testText'> => ({
  label: `play ${left > 1 ? 'up to ' : ''}${left} ${testText} from your discard pile as if in hand`,
  fromDiscardPile: { left },
  testText,
});

// The plays from the discard pile as if in hand (#2912) that the `playAsIfInHand` instructions of the effect of the play at
// `origin`, of the card `title`, opened: one per instruction that named a card, of those cards alone.
const asIfInHandOf = (title: string, origin: ChargeTarget, effect: PlayEffectRecord | null): PendingDiscount[] =>
  (effect?.steps ?? []).flatMap((s) =>
    s.step === 'playAsIfInHand' && !('skipped' in s) && s.ids.length
      ? [{ title, amount: 0, origin, applies: (play) => !!play.id && s.ids.includes(play.id), ...playsAsIfInHand(s.testText, s.upTo) }]
      : [],
  );

// The pending discounts of `turn` (#1656), oldest first: each play of the turn whose card's model makes
// one, less those a later charge used (its source names the play) and those a `discountDismissed`
// entry dismissed. Read from the effective log alone, so an undo, a redo and a reload agree, and the
// next turn has none. A correction of the play that used a discount leaves it used, but a Cancel of it
// (#1728) makes it no play, so the discount it used waits again. A play whose
// choice was taken makes none (#1699): McCoy played at −2 ignores his next ability, the discount, and
// an undo of the choice brings it back. A play that used the discount before the choice keeps its cost.
// The plays from the discard pile as if in hand (#2912) wait here too: a play that used one takes one off, and a
// Dismiss ends them all.
export function pendingDiscountsOf(log: RecordEntry[], turn: number): PendingDiscount[] {
  const open: PendingDiscount[] = [];
  const close = (origin: ChargeTarget) => {
    const i = open.findIndex((d) => sameTarget(d.origin, origin));
    if (i >= 0) open.splice(i, 1);
  };
  effectiveRecord(log).forEach((entry, i) => {
    if (entry.turn !== turn) return;
    if (entry.kind === 'discountDismissed') {
      if (entry.target) close(entry.target);
      return;
    }
    if (entry.kind === 'chargeCorrected' && isRevealedCard(entry.revealed)) {
      // The New Resistance (#1763): a revealed Dissident personnel plays from the draw deck at −3, once.
      const revealed = entry.revealed;
      if (revealed.dissident) {
        open.push({
          title: typeof entry.source === 'string' && entry.source ? entry.source : 'a card',
          label: `revealed ${revealed.name}`,
          amount: 3,
          origin: { entry: i },
          applies: (play) => play.id === revealed.id,
          fromDrawDeck: true,
        });
      }
      return;
    }
    if (entry.kind === 'eventsDownloaded') {
      // K'mtar (#1762): one discount per downloaded card, for the play of that card alone. Its origin is the
      // entry and the card's place in it, which no charge has, since the entry charges nothing.
      const discount = downloadDiscountOf(log, entry);
      downloadedCards(entry).forEach((card, c) =>
        open.push({
          title: entry.source,
          label: `downloaded ${card.name}`,
          amount: discount,
          origin: { entry: i, card: c },
          applies: (play) => play.id === card.id,
        }),
      );
      return;
    }
    // The effect of a play recorded on its own, after a correction of its charge.
    if (entry.kind === 'playEffect' && entry.target && isPlayEffectRecord(entry.effect)) {
      open.push(...asIfInHandOf(entry.card, entry.target, entry.effect));
      return;
    }
    for (const charge of withChoicesTaken(log, chargesOf(entry, i))) {
      if (charge.source?.discount) close(charge.source.discount);
      if (charge.source?.asIfInHand) spendPlayAsIfInHand(open, charge.source.asIfInHand);
      if (entry.kind === 'move' && charge.card && isIndex(charge.target.move) && isIndex(charge.target.card))
        open.push(...asIfInHandOf(charge.card, charge.target, moveEffects(entry.moves[charge.target.move])[charge.target.card] ?? null));
      const made = charge.card && !charge.choiceTaken ? pendingDiscountOf(charge.card, charge.target) : null;
      if (made) open.push(made);
    }
  });
  return open;
}

const NO_TRAITS: CostTurnPlay = { type: '', unique: false, icons: [] };

const isTurnPlay = (play: unknown): play is CostTurnPlay => {
  const p = play as CostTurnPlay | null | undefined;
  const strings = (v: unknown): boolean => v === undefined || (Array.isArray(v) && v.every((i) => typeof i === 'string'));
  return (
    !!p &&
    typeof p.type === 'string' &&
    typeof p.unique === 'boolean' &&
    Array.isArray(p.icons) &&
    p.icons.every((i) => typeof i === 'string') &&
    strings(p.species) &&
    strings(p.skills) &&
    strings(p.keywords) &&
    (p.quadrant === undefined || typeof p.quadrant === 'string') &&
    (p.affiliation === undefined || typeof p.affiliation === 'string')
  );
};

// The cards played in `turn` (#1703), oldest first, by the traits a standing rule tests: every card a
// move of the effective log charged as a play, whatever its cost was corrected to. A play of an entry
// from before #1703 has no traits and passes no test. Read from the log alone, so an undo, a redo and a
// reload agree.
export function turnPlaysOf(log: RecordEntry[], turn: number): CostTurnPlay[] {
  return effectiveRecord(log).flatMap((entry) =>
    entry.turn === turn && entry.kind === 'move'
      ? entry.moves.flatMap((move) => {
          const plays = Array.isArray(move.plays) && move.plays.length === move.cards.length ? move.plays : [];
          return (moveCosts(move) ?? []).flatMap((cost, c) => (cost === null ? [] : [isTurnPlay(plays[c]) ? plays[c] : NO_TRAITS]));
        })
      : [],
  );
}

/**
 * The missions of the table's turn (#2189), from the effective log: the slots attempted (an `attemptStarted` or a
 * `botAttempt`), and those whose mission card turned over (a flip of the table, a completion that flipped it, a
 * `flipMission` instruction of an effect). The log names a mission, so each name finds the slot whose mission bears it now.
 */
export function turnMissionFactsOf(log: RecordEntry[], table: TableState): TurnMissionFacts {
  const slotOf = (name: unknown): number[] => {
    const i = typeof name === 'string' ? table.missions.findIndex((m, k) => !!m.mission && missionName(table, k) === name) : -1;
    return i >= 0 ? [i] : [];
  };
  const attempted = new Set<number>();
  const flipped = new Set<number>();
  for (const entry of effectiveRecord(log)) {
    if (entry.turn !== table.turn) continue;
    if (entry.kind === 'attemptStarted' || entry.kind === 'botAttempt') slotOf(entry.mission).forEach((i) => attempted.add(i));
    if (entry.kind === 'flipMission' || (entry.kind === 'missionCompleted' && entry.effect?.flipped === true))
      slotOf(entry.mission).forEach((i) => flipped.add(i));
    if (
      (entry.kind === 'triggerUsed' || entry.kind === 'triggerEffect' || entry.kind === 'orderUsed' || entry.kind === 'orderEffect') &&
      isPlayEffectRecord(entry.effect)
    )
      entry.effect.steps.forEach((r) => {
        if ('skipped' in r) return;
        if (r.step === 'flipMission') slotOf(r.mission).forEach((i) => flipped.add(i));
        else if (r.flippedMission) slotOf(r.flippedMission.mission).forEach((i) => flipped.add(i));
      });
  }
  return { attempted: [...attempted], flipped: [...flipped] };
}

/**
 * The mission slots the player completed this game (#2561), in the order of the completions of the effective log: each
 * `missionCompleted` entry that completed its mission, by the mission's name, as `turnMissionFactsOf` finds a slot. An
 * undone completion is not in the effective log. A mission completed with no entry (a fixture, an old save) is not
 * known, so it counts as no completion (#2475).
 */
export function gameCompletionsOf(log: RecordEntry[], table: TableState): number[] {
  const out: number[] = [];
  for (const entry of effectiveRecord(log)) {
    if (entry.kind !== 'missionCompleted' || entry.completed !== true) continue;
    const i = table.missions.findIndex((m, k) => !!m.mission && missionName(table, k) === entry.mission);
    if (i >= 0 && !out.includes(i)) out.push(i);
  }
  return out;
}

// The uses offered for each cost of a move (#1713), an empty list for one with none or a malformed save.
const moveUses = (move: RecordMove): CostUse[][] => {
  const uses = Array.isArray(move.uses) && move.uses.length === move.cards.length ? move.uses : [];
  return move.cards.map((_, i) => (Array.isArray(uses[i]) ? uses[i]!.filter(isCostUse) : []));
};

// The counters of a turn (#1607): 7, the grants of the cost models (#1655), and the player's changes to the limit.
export const TURN_COUNTER_LIMIT = 7;

// The entry `target` names with the charge it sets to `cost`, or null when it names no charge.
function withCorrectedCharge(entry: RecordEntry, target: ChargeTarget, cost: number): RecordEntry | null {
  if (entry.kind === 'draw' || entry.kind === 'missionSpend') {
    return target.move === undefined && typeof entry.cost === 'number' ? { ...entry, cost } : null;
  }
  if (entry.kind !== 'move' || !isIndex(target.move) || !isIndex(target.card)) return null;
  const move = entry.moves[target.move];
  const costs = move ? moveCosts(move) : null;
  if (!costs || costs[target.card] === null || costs[target.card] === undefined) return null;
  const moves = entry.moves.map((m, i) => (i === target.move ? { ...m, costs: costs.map((c, j) => (j === target.card ? cost : c)) } : m));
  return { ...entry, moves };
}

// The entry `target` names with that card's play taken out (#1728): its cost null, so no reader counts it
// as a play, and the move reads as a plain move. Null when it names no play.
function withCancelledPlay(entry: RecordEntry, target: ChargeTarget): RecordEntry | null {
  if (entry.kind !== 'move' || !isIndex(target.move) || !isIndex(target.card)) return null;
  const move = entry.moves[target.move];
  const costs = move ? moveCosts(move) : null;
  if (!costs || costs[target.card] === null || costs[target.card] === undefined) return null;
  const moves = entry.moves.map((m, i) => (i === target.move ? { ...m, costs: costs.map((c, j) => (j === target.card ? null : c)) } : m));
  return { ...entry, moves };
}

const effectiveCache = new WeakMap<RecordEntry[], RecordEntry[]>();

// The log with each charge at the cost of the last correction aimed at it (#1607). The play's own
// entry then reads the corrected cost, and the totals count it. A correction made in orders lands in
// the orders group, while its charge sits in play and draw, so this runs over the whole log before
// `logByTurn` groups it. A log with no correction is returned as it is.
// A Cancel of the resolving event (#1728) takes its play out: the counters it spent go back, the
// discount it used waits again, and the standing rules no longer count it.
export function effectiveRecord(log: RecordEntry[]): RecordEntry[] {
  const cached = effectiveCache.get(log);
  if (cached) return cached;
  let result = log;
  log.forEach((entry, i) => {
    if (entry.kind === 'playCancelled') {
      if (!entry.target || !isIndex(entry.target.entry) || entry.target.entry >= i) return;
      const cancelled = withCancelledPlay(result[entry.target.entry], entry.target);
      if (!cancelled) return;
      if (result === log) result = [...log];
      result[entry.target.entry] = cancelled;
      return;
    }
    if (entry.kind !== 'chargeCorrected' || !entry.target || !isIndex(entry.target.entry) || entry.target.entry >= i) return;
    if (typeof entry.to !== 'number' || entry.to < 0) return;
    const corrected = withCorrectedCharge(result[entry.target.entry], entry.target, entry.to);
    if (!corrected) return;
    if (result === log) result = [...log];
    result[entry.target.entry] = corrected;
  });
  effectiveCache.set(log, result);
  return result;
}

// One charge, read from the effective log: its card (null for an unseen card), whether it is a draw,
// and its cost.
export interface RecordCharge {
  target: ChargeTarget;
  card: RecordCard;
  draw: boolean;
  cost: number;
  // Where the table's cost came from (#1654), and whether the player took its choice: a correction
  // aimed at this charge names the choice's source.
  source?: CostSource;
  choiceTaken?: boolean;
  // The count of a counted choice (#1695): the `count` of the last correction that names the source and
  // aims at this charge, 0 with none.
  choiceCount?: number;
  // The uses the cards on the table offered for this play (#1713), each `used` once a correction aimed
  // at this charge names its card. Absent with none.
  uses?: RecordChargeUse[];
}

export interface RecordChargeUse extends CostUse {
  used: boolean;
}

// The charges of the entry at `index` of an effective log.
function chargesOf(entry: RecordEntry, index: number): RecordCharge[] {
  if (entry.kind === 'draw' && typeof entry.cost === 'number') {
    return [{ target: { entry: index }, card: null, draw: true, cost: entry.cost }];
  }
  if (entry.kind === 'missionSpend' && typeof entry.cost === 'number') {
    return [{ target: { entry: index }, card: missionSpendLabel(entry), draw: false, cost: entry.cost }];
  }
  if (entry.kind !== 'move') return [];
  return entry.moves.flatMap((move, m) => {
    const sources = moveSources(move);
    const uses = moveUses(move);
    return (moveCosts(move) ?? []).flatMap((cost, c) =>
      cost === null
        ? []
        : [
            {
              target: { entry: index, move: m, card: c },
              card: move.cards[c] ?? null,
              draw: false,
              cost,
              ...(sources[c] ? { source: sources[c]! } : {}),
              ...(uses[c].length ? { uses: uses[c].map((u) => ({ ...u, used: false })) } : {}),
            },
          ],
    );
  });
}

// The charges with `choiceTaken` set where a correction in `log` took the choice of the charge's source:
// a `chargeCorrected` of its cost, or a `counterLimit` of the turn's limit (#1655), aimed at the charge.
function withChoicesTaken(log: RecordEntry[], charges: RecordCharge[]): RecordCharge[] {
  return charges.map(withUsesTaken(log)).map((charge) => {
    if (isCountedChoice(charge.source?.choice)) return { ...charge, choiceCount: choiceCountOf(log, charge) };
    const taken =
      !!charge.source?.choice &&
      log.some(
        (e) =>
          (e.kind === 'chargeCorrected' || e.kind === 'counterLimit' || e.kind === 'eventsDownloaded') &&
          !(e.kind === 'chargeCorrected' && e.used) &&
          e.source === charge.source!.title &&
          !!e.target &&
          sameTarget(e.target, charge.target),
      );
    return taken ? { ...charge, choiceTaken: true } : charge;
  });
}

// The charge with each use marked `used` where a `chargeCorrected` aimed at it names the use's card (#1713).
const withUsesTaken =
  (log: RecordEntry[]) =>
  (charge: RecordCharge): RecordCharge =>
    charge.uses
      ? {
          ...charge,
          uses: charge.uses.map((use) => ({
            ...use,
            used: log.some(
              (e) =>
                e.kind === 'chargeCorrected' &&
                isUsedCard(e.used) &&
                e.used.id === use.id &&
                !!e.target &&
                sameTarget(e.target, charge.target),
            ),
          })),
        }
      : charge;

// The count of a counted choice of `charge` (#1695): the `count` of the last `chargeCorrected` that names
// its source and aims at it, or 0.
function choiceCountOf(log: RecordEntry[], charge: RecordCharge): number {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (
      e.kind === 'chargeCorrected' &&
      !e.used &&
      e.source === charge.source?.title &&
      !!e.target &&
      sameTarget(e.target, charge.target) &&
      isIndex(e.count)
    ) {
      return e.count;
    }
  }
  return 0;
}

// The charges of the entry at `index` (#1607), corrected.
export const entryCharges = (log: RecordEntry[], index: number): RecordCharge[] => {
  const entry = effectiveRecord(log)[index];
  return entry ? withChoicesTaken(log, chargesOf(entry, index)) : [];
};

// The charges of `turn`, in order: every one of its play and draw segment, corrected.
export const turnCharges = (log: RecordEntry[], turn: number): RecordCharge[] =>
  withChoicesTaken(
    log,
    effectiveRecord(log).flatMap((entry, i) => (entry.turn === turn && entrySegment(entry) === 'playAndDraw' ? chargesOf(entry, i) : [])),
  );

// The limit of counters of `turn` before any cap: 7, the `grants` of the cost models (#1655), and the
// turn's changes, never below 0. A new turn starts at 7 and its grants. The grants read the table as it
// stands now, so they belong to the current turn, the one the counter shows.
// The grants the log keeps for `turn` (#1755): those of its opening hand, decided at the Draw 7 tap. A
// malformed grant of an old save is left out.
export const recordedGrantsOf = (log: RecordEntry[], turn: number): LimitGrant[] =>
  log.flatMap((e) =>
    e.kind === 'openingHand' && e.turn === turn && Array.isArray(e.grants)
      ? e.grants.filter(
          (g) =>
            !!g && typeof g.title === 'string' && typeof g.reason === 'string' && typeof g.amount === 'number' && Number.isFinite(g.amount),
        )
      : [],
  );

export const uncappedTurnCounterLimit = (log: RecordEntry[], turn: number, grants: LimitGrant[] = []): number =>
  Math.max(
    0,
    log.reduce(
      (limit, e) => (e.kind === 'counterLimit' && e.turn === turn && typeof e.delta === 'number' ? limit + e.delta : limit),
      [...grants, ...recordedGrantsOf(log, turn)].reduce((sum, g) => sum + g.amount, TURN_COUNTER_LIMIT),
    ),
  );

// The limit of counters of `turn`: the uncapped limit, never above the `caps` of the cost models (#1704).
// The changes of the turn keep their deltas against the uncapped limit, so a raise under a cap counts
// once the cap goes.
export const turnCounterLimit = (log: RecordEntry[], turn: number, grants: LimitGrant[] = [], caps: LimitCap[] = []): number =>
  cappedLimit(uncappedTurnCounterLimit(log, turn, grants), caps);

// A choice of the turn (#1704) and whether the player took a choice of its model this turn.
export interface TurnChoiceState extends TurnLimitChoice {
  taken: boolean;
}

// Whether the player took a choice of the turn of the model `title` in `turn` (#1704): a `counterLimit`
// of the turn that names it and no charge.
export const turnChoiceTaken = (log: RecordEntry[], turn: number, title: string): boolean =>
  log.some((e) => e.kind === 'counterLimit' && e.turn === turn && e.source === title && !e.target);

export interface TurnCounters {
  spent: number;
  limit: number;
  // The grants of the cost models to the limit (#1655), "Surprise Party +1".
  grants: LimitGrant[];
  // The caps of the cost models on the limit (#1704), with the limit before them, absent with none.
  caps?: LimitCap[];
  uncapped?: number;
  // The choices of the turn of the cost models (#1704), absent with none.
  choices?: TurnChoiceState[];
}

// What the cost models make of the current turn's limit, from the table as it stands: the grants
// (#1655), the caps and the choices of the turn (#1704).
export interface TableLimits {
  grants: LimitGrant[];
  caps: LimitCap[];
  choices: TurnLimitChoice[];
}

export const tableLimits = (table: TableState): TableLimits => {
  const facts = costFactsOf(table, []);
  return { grants: limitGrantsOf(facts), caps: limitCapsOf(facts), choices: turnChoicesOf(facts) };
};

// The grants of the cost models to the current turn's limit (#1655), from the table as it stands.
export const tableLimitGrants = (table: TableState): LimitGrant[] => limitGrantsOf(costFactsOf(table, []));

// The counters `turn` spent and its limit, derived from the log and the grants, caps and choices of the
// table, so an undo, a redo and a reload agree.
export const turnCounters = (
  log: RecordEntry[],
  turn: number,
  grants: LimitGrant[] = [],
  caps: LimitCap[] = [],
  choices: TurnLimitChoice[] = [],
): TurnCounters => {
  const uncapped = uncappedTurnCounterLimit(log, turn, grants);
  return {
    spent: turnCharges(log, turn).reduce((sum, c) => sum + c.cost, 0),
    limit: cappedLimit(uncapped, caps),
    grants: [...grants, ...recordedGrantsOf(log, turn)],
    ...(caps.length ? { caps, uncapped } : {}),
    ...(choices.length ? { choices: choices.map((c) => ({ ...c, taken: turnChoiceTaken(log, turn, c.title) })) } : {}),
  };
};

// The counters each card of an `eventsDownloaded` entry takes off its own play: the discount of the choice
// of the charge it took, or 0 when that charge is gone or offers no download.
function downloadDiscountOf(log: RecordEntry[], entry: { target?: ChargeTarget }): number {
  if (!entry.target || !isIndex(entry.target.entry)) return 0;
  const charge = entryCharges(log, entry.target.entry).find((c) => sameTarget(c.target, entry.target!));
  return isDownloadChoice(charge?.source?.choice) ? charge.source.choice.discount : 0;
}

// The label of a mission's spend in the chip and the list (#1754), "Invented Planet: draw 2", or the
// card a download took.
export const missionSpendLabel = (entry: Extract<RecordEntry, { kind: 'missionSpend' }>): string => {
  const parts = missionSpendRecords(entry).flatMap((s) =>
    'skipped' in s ? [] : s.step === 'draw' ? [`draw ${s.count}`] : s.step === 'download' ? s.cards : [],
  );
  // A placed card's spend (#3284): "Chaotic Space: spend".
  return `${placedSpendOf(entry)?.card ?? entry.mission}: ${parts.join(', ') || 'spend'}`;
};

/**
 * An ability whose uses `abilityUsesThisTurn` counts (#1834): by card instance and ability index for an order
 * (`orderUsed`), a trigger row (`triggerUsed`) and a table use of a play cost (a `chargeCorrected` with `used`, by
 * the use's model `title`); by mission name for a mission spend (`missionSpend`) and by mission name and
 * preventing card for a reveal's prevention (`dilemmaResolved` with `prevented`), since those entries name no instance.
 */
export type AbilityKey =
  // With `title` (#2402, a `UseLimit` of `allCopies`), the uses of every card of that title count, not of `id` alone.
  | { kind: 'order'; id: string; index: number; title?: string }
  // A `botDeck` row (#2113), which has no card instance: by its card title and its index among the card's `botDeck` rows.
  | { kind: 'botDeck'; title: string; index: number }
  // A trigger row; `rule` (#2188) for a rule of the table's, whose `id` is the card it acts on, not a card of its title.
  // With `title` (#2644, a `UseLimit` of `allCopies`), the uses of the row by every card of that title count.
  | { kind: 'trigger'; id: string; index: number; rule?: true; title?: string }
  | { kind: 'tableUse'; id: string; title: string }
  | { kind: 'missionSpend'; mission: string }
  | { kind: 'prevent'; mission: string; prevented: string }
  | { kind: 'attemptAbility'; id: string; index: number };

/**
 * The attempt ability uses of an entry (#2069): an `attemptAbilityUsed` entry itself, and the uses nested in a
 * dilemma's `dilemmaResolved` entry or its continuation, in order. A malformed nested use of a save is left out.
 */
export function attemptAbilityUsesOf(entry: RecordEntry): AttemptAbilityUse[] {
  if (entry.kind === 'attemptAbilityUsed') return [entry];
  if (entry.kind !== 'dilemmaResolved' && entry.kind !== 'dilemmaContinued') return [];
  return nestedUsesOf(entry);
}
const nestedUsesOf = (entry: DilemmaResolvedFields): NestedAttemptAbilityUse[] =>
  Array.isArray(entry.uses) ? entry.uses.filter(isNestedAbilityUse) : [];

/** The trigger uses `entry` is or holds (#2076): a `triggerUsed` entry, or the uses nested in a dilemma's entry. */
export function triggerUsesOf(entry: RecordEntry): TriggerUse[] {
  if (entry.kind === 'triggerUsed') return [entry];
  if (entry.kind !== 'dilemmaResolved' && entry.kind !== 'dilemmaContinued') return [];
  return Array.isArray(entry.uses) ? entry.uses.filter(isNestedTriggerUse) : [];
}

// Whether the offer at `target` is of the trigger row `key`: its source, its row, and whether it is a rule's (#2188).
const sameTriggerKey = (target: TriggerTarget, key: Extract<AbilityKey, { kind: 'trigger' }>, card?: unknown): boolean =>
  (key.title !== undefined
    ? typeof card === 'string' && cardTitleOf(card).toLowerCase() === key.title.toLowerCase()
    : target.source === key.id) &&
  target.row === key.index &&
  !!target.rule === !!key.rule;

// How many uses of the ability `key` `entry` is or holds; with `dilemmaId`, only the uses made while that dilemma was
// faced (#2075), as the entry records it: a trigger's `triggerUsed`, an attempt ability's own entry or a use nested in
// a dilemma's entry. Another kind of use records no dilemma, so it counts none.
function usesOf(entry: RecordEntry, key: AbilityKey, dilemmaId?: string): number {
  if (key.kind === 'attemptAbility')
    return attemptAbilityUsesOf(entry).filter(
      (u) => u.id === key.id && u.ability === key.index && (dilemmaId === undefined || u.dilemmaId === dilemmaId),
    ).length;
  if (key.kind === 'trigger')
    return triggerUsesOf(entry).filter(
      (u) => !!u.target && sameTriggerKey(u.target, key, u.card) && (dilemmaId === undefined || u.dilemmaId === dilemmaId),
    ).length;
  if (dilemmaId !== undefined) return 0;
  return isUseOf(entry, key) ? 1 : 0;
}

// Whether `entry` is one use of the ability `key`.
function isUseOf(entry: RecordEntry, key: AbilityKey): boolean {
  switch (key.kind) {
    case 'order':
      return (
        entry.kind === 'orderUsed' &&
        entry.order === key.index &&
        (key.title !== undefined
          ? typeof entry.card === 'string' && cardTitleOf(entry.card).toLowerCase() === key.title.toLowerCase()
          : entry.id === key.id)
      );
    case 'trigger':
      return entry.kind === 'triggerUsed' && !!entry.target && sameTriggerKey(entry.target, key, entry.card);
    case 'tableUse':
      return entry.kind === 'chargeCorrected' && isUsedCard(entry.used) && entry.used.id === key.id && entry.source === key.title;
    case 'missionSpend':
      return entry.kind === 'missionSpend' && entry.mission === key.mission;
    case 'attemptAbility':
      return entry.kind === 'attemptAbilityUsed' && entry.id === key.id && entry.ability === key.index;
    case 'prevent':
      // An entry since #2140 that holds the use of a prevent row is counted by the row's `trigger` key instead.
      return (
        entry.kind === 'dilemmaResolved' &&
        entry.prevented === key.prevented &&
        typeof entry.went === 'string' &&
        entry.went.includes(key.mission) &&
        !triggerUsesOf(entry).length
      );
    case 'botDeck': {
      if ((entry.kind !== 'botAttempt' && entry.kind !== 'botDrew') || !entry.redrew) return false;
      if (isBotDeckUse(entry.trigger))
        return entry.trigger.title.toLowerCase() === key.title.toLowerCase() && entry.trigger.row === key.index;
      // An entry from before #2113: a use of the row on `dilemmasDrawn`.
      return botDeckRowsOf(key.title)[key.index]?.event.kind === 'dilemmasDrawn';
    }
  }
}

/**
 * The uses of the ability `key` in the whole game (#2113), from the effective log: an undo, which takes the entry out,
 * gives the use back.
 */
export function abilityUsesThisGame(log: RecordEntry[], key: AbilityKey): number {
  return effectiveRecord(log).reduce((n, e) => n + usesOf(e, key), 0);
}

/**
 * The uses of the ability `key` in the mission attempt in progress (#2563), from the effective log: the uses since the
 * last start of an attempt (`attemptStarted`, `botAttempt`), so an undo gives the use back and the next attempt starts
 * at 0.
 */
export function abilityUsesThisAttempt(log: RecordEntry[], key: AbilityKey): number {
  const record = effectiveRecord(log);
  let start = -1;
  record.forEach((e, i) => {
    if (e.kind === 'attemptStarted' || e.kind === 'botAttempt') start = i;
  });
  return record.slice(start + 1).reduce((n, e) => n + usesOf(e, key), 0);
}

/**
 * The uses of the ability `key` in the turn `turn` (#1834), from the effective log: an undo, which takes the entry
 * out, gives the use back, a cancelled play's corrections no longer count, and the next turn starts at 0.
 */
export function abilityUsesThisTurn(log: RecordEntry[], turn: number, key: AbilityKey): number {
  return effectiveRecord(log)
    .filter((e) => e.turn === turn)
    .reduce((n, e) => n + usesOf(e, key), 0);
}

/**
 * The uses of the ability `key` on the dilemma `dilemmaId` (#2075), in the turn `turn`, from the effective log, the
 * nested uses of a dilemma's entry too: an undo gives the use back, and the next dilemma starts at 0.
 */
export function abilityUsesOnDilemma(log: RecordEntry[], turn: number, key: AbilityKey, dilemmaId: string): number {
  return effectiveRecord(log)
    .filter((e) => e.turn === turn)
    .reduce((n, e) => n + usesOf(e, key, dilemmaId), 0);
}

/**
 * Whether the ability `key`, with `limit`, may be used again (#1834): this turn, or, for a `per: 'dilemma'` limit, on
 * the faced dilemma `dilemmaId` (#2075), which no faced dilemma never limits, or, for a `per: 'game'` limit, in the
 * game (#2113), or, for a `per: 'attempt'` limit, in the attempt in progress (#2563). Always with no limit.
 */
export const abilityUsable = (
  log: RecordEntry[],
  turn: number,
  key: AbilityKey,
  limit: UseLimit | undefined,
  dilemmaId?: string,
): boolean =>
  !limit ||
  (limit.per === 'dilemma'
    ? dilemmaId === undefined || withinUseLimit(limit, abilityUsesOnDilemma(log, turn, key, dilemmaId))
    : limit.per === 'game'
      ? withinUseLimit(limit, abilityUsesThisGame(log, key))
      : limit.per === 'attempt'
        ? withinUseLimit(limit, abilityUsesThisAttempt(log, key))
        : withinUseLimit(limit, abilityUsesThisTurn(log, turn, key)));
