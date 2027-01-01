// The game events of a log entry (#1903, part 1 of #1867): what one entry of the effective log did, in the
// vocabulary of the trigger rows (`GameEvent` in `src/lib/triggers/model.ts`). The events derive from the entry
// alone, and the table it left supplies the card instances, so an undo, a redo and a reload agree, as with
// `pendingPlayEffectOf`. Most entries name cards by display name; the table finds the instance again where it
// still holds it, and an event keeps the name alone where it does not.
//
// The readers of one entry are exported for `savedTargetMigration.ts` too (#3260), whose frozen copy of `entryEvents`
// calls them in the order of version 6, to convert an old save's addresses. Nothing else calls that copy.

import { cardDisplayName } from '../../../lib/cardCount';
import { rowCardTitleOf } from '../../../lib/cardTitle';
import type { CostTurnPlay } from '../../../lib/costModels/model';
import { missionAt } from '../../../lib/tableView';
import { dilemmaRequiredSkills, dilemmaRequiresSkill, dilemmaRequirementsUnmet } from '../../../lib/dilemmaBot/pile/requiresSkill';
import {
  STEP_OF_EVENT,
  type GameEvent,
  type DownloadedTo,
  type GameEventCard,
  type GameEventOf,
  type GameEventSegment,
  type PlayedPlace,
  type RevealedDilemmaFacts,
  type SkillUse,
} from '../../../lib/triggers/model';
import { involvedPersonnel } from './completionEffects';
import type { ExchangePlace, RemoveOf } from '../../../lib/effectSteps';
import {
  costRecordStopped,
  entrySegment,
  isIndex,
  moveEffects,
  type PlayEffectRecord,
  type RecordEntry,
  type RecordMove,
  type RecordPlace,
} from './game/record/entries';
import { INTO_ITS_AWAY_TEAM, INTO_THE_HAND, ON_TOP_OF_THE_DRAW_DECK } from './game/download';
import { combatsInProgressOf } from './game/combat';
import {
  pendingDilemmaActionOf,
  pendingOvercomeIndexOf,
  pendingReturnIndexOf,
  requirementSubtractOptionsOf,
  revealedPileAttemptOf,
} from './attempt';
import { attemptingCards, facedDilemmaOf, findInstanceAnywhere, tableReducer, type CardInstance, type TableState } from './tableReducer';
import { modifierCardOf, tableReadOf, tableViewOf } from './tableView';
import { skillLevelsOf } from '../../../lib/attemptAbilities';
import { skillsGainedOf, skillsLostOf, timedSkillsOf } from '../../../lib/modifiers';
import { turnPlayOf } from './costFacts';

const nameOf = (c: CardInstance): string => (c.card ? cardDisplayName(c.card) : '');

// Every card of the table with its place: the away teams, the ship rows, the crews, the cards placed on the
// mission cards, the ships and the core cards, the core, the resolving zone, and the piles.
interface Located {
  instance: CardInstance;
  place: PlayedPlace | 'hand' | 'discard' | 'brig' | 'commanded' | 'pile';
  missionIndex?: number;
  shipId?: string;
  // The name of the card it is placed on, or of the ship whose crew it is in.
  on?: string;
}

function locatedCards(table: TableState): Located[] {
  const out: Located[] = [];
  const placed = (holder: CardInstance, missionIndex: number | undefined, place: PlayedPlace) =>
    (holder.placedOn ?? []).forEach((instance) => out.push({ instance, place, missionIndex, on: nameOf(holder) }));
  table.missions.forEach((slot, missionIndex) => {
    if (slot.mission) placed(slot.mission, missionIndex, 'missionCard');
    slot.awayTeam.forEach((instance) => out.push({ instance, place: 'awayTeam', missionIndex }));
    slot.ships.forEach((ship) => {
      out.push({ instance: ship, place: 'shipRow', missionIndex });
      placed(ship, missionIndex, 'placed');
      (ship.crew ?? []).forEach((instance) => out.push({ instance, place: 'crew', missionIndex, shipId: ship.id, on: nameOf(ship) }));
    });
  });
  table.core.forEach((instance) => {
    out.push({ instance, place: 'core' });
    placed(instance, undefined, 'placed');
  });
  table.resolving.forEach((instance) => out.push({ instance, place: 'resolving' }));
  table.hand.forEach((instance) => out.push({ instance, place: 'hand' }));
  table.discard.forEach((instance) => out.push({ instance, place: 'discard' }));
  (table.botBrig ?? []).forEach((instance) => out.push({ instance, place: 'brig' }));
  // The player's cards the bot took command of (#2450).
  (table.botCommanded ?? []).forEach((instance) => out.push({ instance, place: 'commanded' }));
  table.brig.forEach((instance) => out.push({ instance, place: 'brig' }));
  return out;
}

const missionName = (table: TableState, index: number | undefined): string => {
  const mission = index === undefined ? undefined : table.missions[index]?.mission;
  return mission ? nameOf(mission) : '';
};

// Whether a located card stands at the place a move logged.
function atPlace(table: TableState, found: Located, to: RecordPlace): boolean {
  switch (to.kind) {
    case 'awayTeam':
      return found.place === 'awayTeam' && missionName(table, found.missionIndex) === to.mission;
    case 'shipRow':
      return found.place === 'shipRow' && missionName(table, found.missionIndex) === to.mission;
    case 'crew':
      return found.place === 'crew' && found.on === to.ship;
    case 'on':
      return (found.place === 'missionCard' || found.place === 'placed') && found.on === to.card;
    case 'core':
    case 'resolving':
      return found.place === to.kind;
    default:
      return false;
  }
}

// The instance a move logged at `to` by `name`: the one at that place, else none.
function playedInstance(table: TableState, name: string, to: RecordPlace): Located | null {
  return locatedCards(table).find((f) => nameOf(f.instance) === name && atPlace(table, f, to)) ?? null;
}

// A card the log named, with its instance id where `pick` finds it, the last such card of the place.
export function namedCard(table: TableState, name: string, pick: (f: Located) => boolean): GameEventCard {
  const found = locatedCards(table).filter((f) => nameOf(f.instance) === name && pick(f));
  const last = found[found.length - 1];
  return last ? { id: last.instance.id, name } : { name };
}

// The cards of a list of names (#2626): a name repeated m times takes the last m cards of that name, the k-th repeat the
// k-th of them in the table's order, so two copies in one op name two cards. A single name takes the last, as namedCard.
export function namedCards(table: TableState, cardNames: string[], pick: (f: Located) => boolean): GameEventCard[] {
  const counts = new Map<string, number>();
  for (const n of cardNames) counts.set(n, (counts.get(n) ?? 0) + 1);
  const taken = new Map<string, number>();
  return cardNames.map((name) => {
    const k = taken.get(name) ?? 0;
    taken.set(name, k + 1);
    const found = locatedCards(table).filter((f) => nameOf(f.instance) === name && pick(f));
    const card = found.slice(-(counts.get(name) ?? 1))[k];
    return card ? { id: card.instance.id, name } : { name };
  });
}

export const onTable = (f: Located): boolean => f.place === 'awayTeam' || f.place === 'crew' || f.place === 'shipRow';

export const names = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

const isTurnPlay = (play: unknown): play is CostTurnPlay =>
  typeof play === 'object' && play !== null && typeof (play as CostTurnPlay).type === 'string';

// The plays of a move: each card whose cost is a number. A move of an entry from before #1703 has no `plays`.
export function playedEvents(table: TableState, move: RecordMove): GameEvent[] {
  if (!Array.isArray(move.costs)) return [];
  return move.costs.flatMap((cost, c) => {
    const name = move.cards[c];
    if (typeof cost !== 'number' || !name) return [];
    const found = playedInstance(table, name, move.to);
    const traits = move.plays?.[c];
    const place: PlayedPlace = found
      ? (found.place as PlayedPlace)
      : move.to.kind === 'core' || move.to.kind === 'resolving'
        ? move.to.kind
        : 'other';
    return [
      {
        kind: 'played' as const,
        card: found ? { id: found.instance.id, name } : { name },
        type: String(found?.instance.card?.type ?? (isTurnPlay(traits) ? traits.type : '')).toLowerCase(),
        ...(isTurnPlay(traits) ? { traits } : {}),
        place,
        ...(found?.missionIndex !== undefined ? { missionIndex: found.missionIndex } : {}),
        ...(found?.shipId !== undefined ? { shipId: found.shipId } : {}),
      },
    ];
  });
}

/**
 * The pending play of a held `move` entry (#2057, `TableState.heldPlay`): one `aboutToPlay` for each play of its moves,
 * read as `played` reads it on the table the play would leave, "that card enters play at the location specified by the
 * Active Player" (Glossary › playing a card, step 7, p. 18), so a filter reads the same card, type, traits and place.
 * A card a prevent took out of the play is in none of the moves still pending, so its event keeps the name alone; none
 * once the play is no longer pending.
 */
export function aboutToPlayEvents(table: TableState, moves: RecordMove[]): GameEvent[] {
  const held = table.heldPlay;
  if (!held) return [];
  const { heldPlay: _pending, ...unheld } = table;
  const landed = held.moves.reduce<TableState>(tableReducer, unheld);
  return moves.flatMap((m) => playedEvents(landed, m).map((e): GameEvent => (e.kind === 'played' ? { ...e, kind: 'aboutToPlay' } : e)));
}

/**
 * The moves of ships by the Move a Ship order in a `move` entry (#2153): one `shipMoved` for each ship, after it is at
 * its destination. "This order allows you to move your ship from one mission to another." (Rulebook v4, 2. Execute
 * Orders › Order – Move a Ship, p. 10). The table has no Move button: a drag is the move, so the log tells the order
 * from a fix. A move is the order when it goes from one mission's ship row to another mission's, with the Range it used
 * recorded (`RecordMove.range`), in the orders segment. The same drag in play and draw or in discard is a fix of the
 * table and gives no event, nor does a move of a crew or an away team.
 */
export function shipMovedEvents(table: TableState, move: RecordMove, segment: GameEventSegment): GameEvent[] {
  const { from, to } = move;
  if (segment !== 'orders' || from.kind !== 'shipRow' || to.kind !== 'shipRow' || from.mission === to.mission || !Array.isArray(move.range))
    return [];
  const view = tableViewOf(table);
  const end = (mission: string): GameEventOf<'shipMoved'>['from'] | null => {
    const slot = view.missions.find((m) => !m.empty && m.name === mission);
    return slot ? { missionIndex: slot.index, quadrant: slot.quadrant, headquarters: slot.type === 'h' } : null;
  };
  const left = end(from.mission);
  const reached = end(to.mission);
  if (!left || !reached) return [];
  // Two ships of one name in one move: the first name finds the first such ship at the destination, and so on.
  const seen = new Map<string, number>();
  return move.cards.flatMap((name) => {
    if (!name) return [];
    const nth = seen.get(name) ?? 0;
    seen.set(name, nth + 1);
    const found = locatedCards(table).filter((f) => nameOf(f.instance) === name && atPlace(table, f, to))[nth];
    return [{ kind: 'shipMoved' as const, ship: found ? { id: found.instance.id, name } : { name }, from: left, to: reached }];
  });
}

// The start of an attempt: the slot and the ship from the attempt in progress, or, after it ended, the slot of the
// mission's name with no ship; the attempting personnel only while it is in progress.
export function attemptEvent(table: TableState, mission: string, bot: boolean): GameEvent {
  const { attempt } = table;
  const missionIndex = attempt ? attempt.missionIndex : table.missions.findIndex((s) => s.mission && nameOf(s.mission) === mission);
  const row = attempt ? (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? []) : [];
  const shipId = attempt?.shipId;
  return {
    kind: 'attemptStarted',
    missionIndex,
    ...(shipId !== undefined ? { shipId } : {}),
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => c.id),
    ...(bot ? { bot: true as const } : {}),
  };
}

/**
 * Step 2.e of an attempt (#2176): "e. "When . . . (choose/chosen) dilemmas" triggers process." after "d. Opponent selects
 * any number (0 or more) of dilemmas from those drawn, uses them to form the dilemma stack, and places the rest face up
 * on the bottom of the dilemma pile." (Rulebook v4, Glossary › attempting missions, p. 16). The chosen dilemmas are the
 * stack. The unchosen ones are the ids the entry recorded, each found where it is now, so a response that moves one
 * leaves the event as it was; an entry from before #2176 recorded none. It fires with no unchosen dilemma too: the step
 * still happens.
 */
export function chosenEvent(table: TableState, mission: string, unchosen: unknown, bot: boolean): GameEvent {
  const missionIndex = table.attempt
    ? table.attempt.missionIndex
    : table.missions.findIndex((s) => s.mission && nameOf(s.mission) === mission);
  const ids = Array.isArray(unchosen) ? unchosen.filter((id): id is string => typeof id === 'string') : [];
  const card = (id: string): GameEventCard => {
    const found = findInstanceAnywhere(table, id);
    return { id, name: found ? nameOf(found.instance) : '' };
  };
  return {
    kind: 'dilemmasChosen',
    missionIndex,
    chosen: table.dilemmaStack.map((c) => ({ id: c.id, name: nameOf(c) })),
    unchosen: ids.map(card),
    ...(bot ? { bot: true as const } : {}),
  };
}

/** The cover an entry recorded (#2262): each use with an id and its skills; none from an entry from before. */
function usedSkillsOf(entry: Extract<RecordEntry, { kind: 'missionCompleted' }>): SkillUse[] {
  if (!Array.isArray(entry.usedSkills)) return [];
  return entry.usedSkills.flatMap((u) => (u && typeof u.id === 'string' ? [{ id: u.id, skills: names(u.skills) }] : []));
}

export function completedEvent(table: TableState, entry: Extract<RecordEntry, { kind: 'missionCompleted' }>): GameEvent | null {
  const { mission } = entry;
  const usedSkills = usedSkillsOf(entry);
  const missionIndex = table.missions.findIndex((s) => s.mission && nameOf(s.mission) === mission);
  if (missionIndex < 0) return null;
  const slot = missionAt(tableViewOf(table), missionIndex);
  return {
    kind: 'missionCompleted',
    missionIndex,
    quadrant: slot?.quadrant ?? '',
    type: slot?.type ?? '',
    requirements: slot?.requirements ?? '',
    involved: involvedPersonnel(table, missionIndex).map((c) => c.id),
    ...(usedSkills.length ? { usedSkills } : {}),
    ...(usedSkills.length && typeof entry.branch === 'number' ? { branch: entry.branch } : {}),
    ...(typeof entry.began === 'number' ? { began: entry.began } : {}),
    ...(Array.isArray(entry.stoppedDuring) ? { stoppedDuring: names(entry.stoppedDuring) } : {}),
  };
}

// The top card of the facing stack, revealed by this flip: face up, named by the entry, in `'face'`.
export function revealedEvent(table: TableState, entry: Extract<RecordEntry, { kind: 'flip' }>): GameEvent | null {
  const top = table.dilemmaStack[0];
  if (table.attempt?.phase !== 'face' || !top || top.face !== 'up') return null;
  const name = nameOf(top);
  if (!Array.isArray(entry.cards) || !entry.cards.some((c) => c?.face === 'up' && c.name === name)) return null;
  const snapshot = table.attempt.revealSnapshot;
  const picks = snapshot && snapshot.dilemmaId === top.id && Array.isArray(snapshot.picks) ? snapshot.picks.map(names) : [];
  return dilemmaRevealedEventOf(table, top, picks);
}

/** The `dilemmaRevealed` event of `top`, the revealed top card of the facing stack, with the kept `picks`, by name. */
export function dilemmaRevealedEventOf(table: TableState, top: CardInstance, picks: string[][]): GameEventOf<'dilemmaRevealed'> {
  const revealed = revealedDilemmasOf(table);
  const facing = facingPersonnelOf(table, top);
  return {
    kind: 'dilemmaRevealed',
    dilemma: { id: top.id, name: nameOf(top) },
    dilemmaType: String(top.card?.dilemmatype ?? '').toLowerCase(),
    picks,
    ...(top.card ? { cardTitle: rowCardTitleOf(top.card) } : {}),
    ...(table.attempt ? { missionIndex: table.attempt.missionIndex } : {}),
    ...(revealed ? { revealed } : {}),
    ...(facing ? { facing } : {}),
  };
}

// The personnel who face `top` in a bot attempt (#2141): those unstopped in its reveal snapshot, by name. A stop after
// the reveal does not take a personnel out: "Each copy of that dilemma this personnel faces". Undefined outside a bot
// attempt or with no snapshot of `top`.
function facingPersonnelOf(table: TableState, top: CardInstance): GameEventOf<'dilemmaRevealed'>['facing'] {
  const { attempt } = table;
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || attempt.botSpend === undefined || !snapshot || snapshot.dilemmaId !== top.id) return undefined;
  return snapshot.personnel.flatMap((p) => {
    const instance = p.stopped ? undefined : findInstanceAnywhere(table, p.id)?.instance;
    return instance ? [{ id: p.id, name: nameOf(instance) }] : [];
  });
}

// The dilemmas a bot attempt revealed (#2140), in order (`Attempt.botRevealed`), each with its printed cost and whether
// it requires a skill, read once and only when a row asks: "a cost of 1 or more and does not require a skill" (Sigma
// Iotia II). Undefined outside a bot attempt, so a game by hand never qualifies. A dilemma that cannot be read against
// the attempt requires a skill, as it qualifies for nothing.
function revealedDilemmasOf(table: TableState): RevealedDilemmaFacts[] | undefined {
  const attempt = table.attempt;
  if (!attempt || attempt.botSpend === undefined) return undefined;
  let pileAttempt: ReturnType<typeof revealedPileAttemptOf> | null = null;
  const pileAttemptOf = () => (pileAttempt ??= revealedPileAttemptOf(table));
  return (attempt.botRevealed ?? []).flatMap((id) => {
    const card = findInstanceAnywhere(table, id)?.instance.card;
    if (!card) return [];
    const n = Number(card.cost);
    let requires: boolean | undefined;
    let skills: string[] | undefined;
    let unmet: boolean | undefined;
    return [
      {
        id,
        cost: Number.isFinite(n) ? n : 0,
        get requiresSkill() {
          if (requires === undefined) {
            const read = pileAttemptOf();
            requires = !read || dilemmaRequiresSkill(card, read);
          }
          return requires;
        },
        // Montgomery Scott Relic (#2827): a dilemma that cannot be read against the attempt requires none.
        get requiredSkills() {
          if (skills === undefined) {
            const read = pileAttemptOf();
            skills = read ? dilemmaRequiredSkills(card, read) : [];
          }
          return skills;
        },
        // James T. Kirk Living Legend (#3024): a dilemma that cannot be read against the attempt has none unmet.
        get requirementsUnmet() {
          if (unmet === undefined) {
            const read = pileAttemptOf();
            unmet = !!read && dilemmaRequirementsUnmet(card, read);
          }
          return unmet;
        },
      },
    ];
  });
}

/**
 * The moment of the dilemma the table faces (#2075), or null when it faces none (`facedDilemmaOf`): the dilemma, the
 * attempted mission's slot and the unstopped personnel of the attempting group, at step `'dilemma.action'`. The
 * "When … facing a dilemma" responses wait for it.
 */
export function facingDilemmaEventOf(table: TableState): GameEvent | null {
  const faced = facedDilemmaOf(table);
  const attempt = table.attempt;
  if (!faced || !attempt) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return {
    kind: 'facingDilemma',
    dilemma: { id: faced.id, name: nameOf(faced) },
    missionIndex: attempt.missionIndex,
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) })),
    step: STEP_OF_EVENT.facingDilemma,
  };
}

/**
 * Step 3.b of a bot attempt (#2186), or null: "b. "When . . . dilemma . . . about to (be) reveal(ed)" triggers process.
 * c. Opponent reveals the top card of the dilemma stack to Active Player. d. "When . . . reveal" triggers process."
 * (Rulebook v4, Glossary › attempting missions, p. 16). It holds while the top card of the stack is face down and not
 * yet revealed (`Attempt.botRevealed`), the attempt is not failing, and some attempting personnel is unstopped: with
 * none, the rest of the stack is overcome and nothing is revealed. The dilemma has its id and no name, as the player
 * has not seen it. A game by hand has no 3.b: the owner chose bot attempts only. Derived, never stored, so an undo and
 * a reload restore the moment; the `flip` of Reveal ends it.
 */
export function aboutToRevealEventOf(table: TableState): GameEventOf<'aboutToRevealDilemma'> | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'face' || attempt.failing || !top || top.face !== 'down') return null;
  if (attempt.botRevealed?.includes(top.id)) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) }));
  if (!personnel.length) return null;
  return {
    kind: 'aboutToRevealDilemma',
    dilemma: { id: top.id, name: 'a face-down dilemma' },
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel,
    bot: true,
    step: STEP_OF_EVENT.aboutToRevealDilemma,
  };
}

/**
 * Step 3.g of the revealed dilemma of a bot attempt (#2185), or null: "f. Check dilemma for duplication, type, and cost.
 * If it fails any of these, it is overcome. Otherwise, the dilemma's cost is deducted from the total allowed. g. "When .
 * . . about to face . . . dilemma" triggers process." (Rulebook v4, Glossary › attempting missions, p. 16). It holds
 * while the face-up top card of the stack has its reveal snapshot and no action of its Resolve has applied (no
 * `applied`, no recorded choice, not resolved), and some attempting personnel is unstopped. The table runs the cost
 * check only for the bot, so a game by hand has no 3.g. `aboutToFaceTriggersOf` also drops it for a dilemma the cost
 * check overcame, a 3.d prevent prevented or a card returned, which is never faced. `faced` counts the dilemmas faced
 * in this attempt, this one included, from `log`: a dilemma prevented, returned or overcome at its reveal was not
 * faced. Derived, never stored, so an undo and a reload restore the moment.
 */
/**
 * The dilemmas beneath the attempted mission that no attempt faced this turn (#2187), each with its `dilemmatype`
 * lowercased: a `dilemmaResolved` entry of this turn faced its instance unless it prevented, returned or overcame it at
 * the reveal. Telle Macet's Aide's "a dual dilemma beneath this mission that this personnel has not faced this turn"
 * reads it: the table does not record who faced a dilemma, so a dilemma any attempt faced this turn is left out.
 */
export function underUnfacedOf(table: TableState, log: RecordEntry[]): (GameEventCard & { dilemmaType: string })[] {
  const attempt = table.attempt;
  if (!attempt) return [];
  const faced = new Set(
    log.flatMap((e) =>
      e.kind === 'dilemmaResolved' && e.turn === table.turn && typeof e.dilemmaId === 'string' && !(e.prevented || e.returned || e.overcome)
        ? [e.dilemmaId]
        : [],
    ),
  );
  return (table.missions[attempt.missionIndex]?.underMission ?? [])
    .filter((c) => c.card?.type === 'dilemma' && !faced.has(c.id))
    .map((c) => ({ id: c.id, name: nameOf(c), dilemmaType: String(c.card?.dilemmatype ?? '').toLowerCase() }));
}

export function aboutToFaceEventOf(table: TableState, log: RecordEntry[] = []): GameEventOf<'aboutToFaceDilemma'> | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  const snapshot = attempt?.revealSnapshot;
  if (!attempt || attempt.botSpend === undefined || attempt.phase !== 'face' || !top || top.face !== 'up') return null;
  if (!snapshot || snapshot.dilemmaId !== top.id || snapshot.resolved || snapshot.overcome || snapshot.applied?.length || snapshot.chosen)
    return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) }));
  if (!personnel.length) return null;
  const revealed = attempt.botRevealed ?? [];
  const before = revealed.slice(0, Math.max(0, revealed.indexOf(top.id)));
  const unfaced = new Set(
    log.flatMap((e) =>
      e.kind === 'dilemmaResolved' && !e.progress && typeof e.dilemmaId === 'string' && (e.prevented || e.returned || e.overcome)
        ? [e.dilemmaId]
        : [],
    ),
  );
  return {
    kind: 'aboutToFaceDilemma',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel,
    faced: before.filter((id) => !unfaced.has(id)).length + 1,
    bot: true,
    dilemmaType: String(top.card?.dilemmatype ?? '').toLowerCase(),
    underUnfaced: underUnfacedOf(table, log),
    step: STEP_OF_EVENT.aboutToFaceDilemma,
  };
}

/**
 * Step 5.b of the attempt in progress (#2672), or null: "5. Complete mission attempt a. "(When/While) . . . attempting
 * a mission" triggers process and may be used until the end of the mission attempt. b. "(When/While) . . . checking
 * . . . mission requirements" triggers process and may be used until the end of the mission attempt. c. Active Player
 * shows all requirements needed to complete the mission." (Rulebook v4, Glossary › attempting missions, p. 16). It holds
 * while the `checkingRequirements` span does (the stack of an attempt in `'face'` is empty), the attempt is not failing,
 * its mission is not completed, and some attempting personnel is unstopped. `skills` are the skills the requirements
 * name now (`requirementSubtractOptionsOf`). "If the mission requirements change at any point during part 5, return to
 * the beginning of part 5" (5.d), so it stays open after a use. Derived, never stored, so an undo and a reload restore it.
 */
export function checkingRequirementsEventOf(table: TableState): GameEventOf<'checkingRequirements'> | null {
  const attempt = table.attempt;
  if (!attempt || attempt.phase !== 'face' || attempt.failing || table.dilemmaStack.length) return null;
  if (table.missions[attempt.missionIndex]?.completed) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  const personnel = row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) }));
  if (!personnel.length) return null;
  return {
    kind: 'checkingRequirements',
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel,
    skills: requirementSubtractOptionsOf(table),
    step: STEP_OF_EVENT.checkingRequirements,
  };
}

/**
 * The combat in progress (#2655), or null: a combat, not an engagement, that a card's text began and that has no result
 * yet (`combatsInProgressOf`), with its mission, the ship of a crew, and the personnel its begin involved that are still
 * on the table, the subjects a "When your … personnel is in combat" row reads. The rulebook has no timing entry for "is
 * in combat"; the span is the combat's own, "Choose one of your personnel present … The combat involves all of your
 * unstopped personnel there" (Other Important Rules › Combat, p. 13) until the totals are compared (p. 14). A use there
 * adds to the total the result reads, so the window closes at the result. Derived, never stored, so an undo and a
 * reload restore it.
 */
export function inCombatEventOf(table: TableState): GameEventOf<'inCombat'> | null {
  const combat = combatsInProgressOf(table).find((c) => !c.begin.ships && !c.resulted);
  if (!combat) return null;
  const { begin } = combat;
  const onTable = table.missions.flatMap((slot) => [...slot.awayTeam, ...slot.ships.flatMap((ship) => ship.crew ?? [])]);
  const personnel = begin.involved.flatMap((id) => {
    const found = onTable.find((c) => c.id === id);
    return found ? [{ id, name: nameOf(found) }] : [];
  });
  const ship = table.missions[begin.missionIndex]?.ships.find((s) => (s.crew ?? []).some((c) => begin.involved.includes(c.id)));
  return {
    kind: 'inCombat',
    missionIndex: begin.missionIndex,
    ...(ship ? { shipId: ship.id } : {}),
    personnel,
    step: STEP_OF_EVENT.inCombat,
  };
}

/**
 * Step 2.a of the attempt in progress (#2151), or null: "2. Draw Dilemmas a. "When . . . about to draw dilemmas"
 * triggers process. b. Opponent draws dilemmas from his or her dilemma pile equal to the number announced (plus or
 * minus any modifiers, minimum 0)." (Rulebook v4, Glossary › attempting missions, p. 16). It holds while the attempt
 * is in the dilemma choice and no dilemma is drawn for it yet: the first draw of a solo choice, or the bot's draw
 * (`botAttempt`, `botDrawDilemmas`), ends it. It carries the attempt's draw and spend as they stand, which a 2.a
 * response changes, and is derived, never stored, so an undo and a reload restore an attempt waiting in it.
 */
export function aboutToDrawEventOf(table: TableState): GameEvent | null {
  const attempt = table.attempt;
  if (!attempt || attempt.phase !== 'choose' || attempt.drawn !== 0) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return {
    kind: 'aboutToDrawDilemmas',
    missionIndex: attempt.missionIndex,
    ...(attempt.shipId !== undefined ? { shipId: attempt.shipId } : {}),
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) })),
    draw: attempt.draw,
    spend: attempt.spend,
    ...(attempt.botSpend !== undefined ? { bot: true as const } : {}),
    step: STEP_OF_EVENT.aboutToDrawDilemmas,
  };
}

/**
 * Step 2.c of a solo attempt (#2657), or null: "b. Opponent draws dilemmas from his or her dilemma pile equal to the
 * number announced … c. "When . . . drawn dilemmas" triggers process. d. Opponent selects any number (0 or more) of
 * dilemmas from those drawn, uses them to form the dilemma stack" (Rulebook v4, Glossary › attempting missions, p. 16).
 * In a game with no bot the player draws for the attempt, one tap at a time, so the step holds once the draw is done:
 * the attempt is in its choice, its `drawn` has reached its `draw` or the dilemma pile is empty, and no `move` since the
 * attempt began took a card out of the dilemma hand, which begins 2.d. "You may use game text that works when you have
 * "drawn dilemmas" even if you drew 0 dilemmas or 1 dilemma." (Glossary › dilemmas, p. 17), so a draw of 0 opens it too.
 * A bot game's draw gives its own event (`botAttempt`, `botDrew`). The event carries the count and the dilemmas of the
 * dilemma hand, "those dilemmas". Derived, never stored, so an undo and a reload restore an attempt waiting in it.
 */
export function drawnDilemmasEventOf(table: TableState, log: RecordEntry[]): GameEventOf<'dilemmasDrawn'> | null {
  const attempt = table.attempt;
  if (!attempt || attempt.botSpend !== undefined || attempt.phase !== 'choose') return null;
  if (attempt.drawn < attempt.draw && table.dilemmaPile.length > 0) return null;
  const start = log.findLastIndex((e) => e.kind === 'attemptStarted' || e.kind === 'botAttempt');
  const chose = log
    .slice(start + 1)
    .some((e) => e.kind === 'move' && Array.isArray(e.moves) && e.moves.some((m) => m?.from?.kind === 'dilemmaHand'));
  if (chose) return null;
  return {
    kind: 'dilemmasDrawn',
    count: attempt.drawn,
    missionIndex: attempt.missionIndex,
    dilemmas: table.dilemmaHand.map((c) => ({ id: c.id, name: nameOf(c) })),
    step: STEP_OF_EVENT.dilemmasDrawn,
  };
}

/**
 * The pending action of the revealed dilemma as an "about to" event (#2076), or null: the next action of its list after
 * the progress (`pendingDilemmaActionOf`), with its op, its personnel and its index, at step `'dilemma.action'`. It is
 * derived, never stored, and no log entry gives it, so no `stopped` or `killed` subscriber hears an action that has not
 * happened. Null once a prevent was used on that action: "If a card, action, or effect is prevented, no further
 * response actions to that card, action, or effect may be taken" (Rulebook v4, Glossary › actions › Response actions,
 * p. 15). `prevented`: the card that prevents the whole dilemma (`revealedPreventionOf`), which leaves it no pending action.
 */
export function aboutToEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || !top) return null;
  const pending = pendingDilemmaActionOf(table, prevented);
  // A captive freed into the attempt (#3189) is no action a personnel is about to suffer.
  if (
    !pending?.action.op ||
    pending.action.op === 'join' ||
    attempt.revealSnapshot?.preventedActions?.some((p) => p.index === pending.index)
  )
    return null;
  let requires: boolean | undefined;
  return {
    kind: 'aboutTo',
    op: pending.action.op,
    cards: pending.action.ids.map((id) => {
      const instance = findInstanceAnywhere(table, id)?.instance;
      return { id, name: instance ? nameOf(instance) : '' };
    }),
    byDilemma: true,
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action: pending.index,
    dilemmaCost: Number(top.card?.cost) || 0,
    // Read once and only when a row asks (#2864), as `revealedDilemmasOf` reads it: a dilemma that cannot be read
    // against the attempt requires a skill.
    get dilemmaRequiresSkill() {
      if (requires === undefined) {
        const read = revealedPileAttemptOf(table);
        requires = !read || dilemmaRequiresSkill(top.card, read);
      }
      return requires;
    },
    step: STEP_OF_EVENT.aboutTo,
  };
}

/**
 * The pending fail of the attempt in progress and its stop (#2196), or null: "c. Active Player shows all requirements
 * needed to complete the mission. If he or she cannot, all of the personnel involved are stopped and all "When . . .
 * fail a mission attempt" triggers … process." (Rulebook v4, Glossary › attempting missions, 5.c, p. 16). It holds
 * while the attempt is failing (`Attempt.failing`), at step `'attempt.aboutToFail'`: `involved`, the unstopped
 * personnel of the attempting row, and `cards`, those the stop would stop, less the ones a prevent took out. Derived,
 * never stored, so no `stopped` subscriber hears a stop that has not happened.
 */
export function aboutToFailEventOf(table: TableState): GameEvent | null {
  const attempt = table.attempt;
  if (!attempt?.failing) return null;
  const notStopped = new Set(attempt.failing.notStopped ?? []);
  const involved = (attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [])
    .filter((c) => c.card?.type === 'personnel' && !c.stopped)
    .map((c) => ({ id: c.id, name: nameOf(c) }));
  return {
    kind: 'aboutToFail',
    missionIndex: attempt.missionIndex,
    cards: involved.filter((c) => !notStopped.has(c.id)),
    involved,
    step: STEP_OF_EVENT.aboutToFail,
  };
}

/**
 * The pending overcome of the faced dilemma as an "about to be overcome" event (#2170, part C of #2087), or null: "4.
 * Overcoming Dilemmas a. After all dilemma actions are processed, if the Active Player has not been instructed to place
 * it somewhere, it is overcome." (Rulebook v4, Glossary › attempting missions, p. 16). The "When … about to be
 * overcome" responses answer it first, at step `'dilemma.aboutToOvercome'`. In a bot game, while the next action of
 * the revealed dilemma's Resolve is its overcome (`pendingOvercomeIndexOf`), so the stepped Resolve stops before it; in
 * a solo game, where the player moves dilemmas by hand, while the attempt faces the face-up top card of the stack,
 * before the player moves it (the owner's answer 4 on #2087). Derived, never stored.
 */
export function aboutToOvercomeEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.phase !== 'face' || !top || top.face !== 'up') return null;
  const bot = attempt.botSpend !== undefined;
  const action = bot ? pendingOvercomeIndexOf(table, prevented) : 0;
  if (action === null) return null;
  return {
    kind: 'aboutToOvercome',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action,
    ...(bot ? { bot: true as const } : {}),
    step: STEP_OF_EVENT.aboutToOvercome,
  };
}

/**
 * The pending return of the faced dilemma to the dilemma pile as an "about to be returned" event (#2491), or null:
 * Facing Dilemmas (p. 11), "Sometimes a dilemma will tell you to place it in a specific location, like back in your
 * opponent's dilemma pile (place such cards face up on the bottom of that pile)". The "When … about to be returned"
 * responses answer it first, at step `'dilemma.aboutToReturn'`, while the next action of the revealed dilemma's Resolve
 * is its own return (`pendingReturnIndexOf`), so the stepped Resolve stops before it. Only in a bot game: in a solo game
 * the player moves the dilemma by hand, and no return action is there to wait for. Derived, never stored.
 */
export function aboutToReturnEventOf(table: TableState, prevented: string | null = null): GameEvent | null {
  const attempt = table.attempt;
  const top = table.dilemmaStack[0];
  if (!attempt || attempt.phase !== 'face' || attempt.botSpend === undefined || !top || top.face !== 'up') return null;
  const action = pendingReturnIndexOf(table, prevented);
  if (action === null) return null;
  const row = attemptingCards(table, attempt.missionIndex, attempt.shipId) ?? [];
  return {
    kind: 'aboutToReturn',
    dilemma: { id: top.id, name: nameOf(top) },
    missionIndex: attempt.missionIndex,
    action,
    personnel: row.filter((c) => c.card?.type === 'personnel' && !c.stopped).map((c) => ({ id: c.id, name: nameOf(c) })),
    step: STEP_OF_EVENT.aboutToReturn,
  };
}

/**
 * The overcome of the dilemma a "When … about to be overcome" response exchanged for the faced one (#2170), from the
 * `exchangeDilemma` record of its use: The Trial Never Ended's "(The new dilemma is overcome.)". The faced dilemma went
 * to the dilemma pile, not beneath the mission, so it gives none.
 */
export function exchangedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const steps = Array.isArray(entry.effect?.steps) ? entry.effect.steps : [];
  return steps.flatMap((s) => {
    if (s?.step !== 'exchangeDilemma' || 'skipped' in s || typeof s.took !== 'string' || typeof s.mission !== 'string') return [];
    const { took, mission } = s;
    const missionIndex = table.missions.findIndex((m) => m.mission && nameOf(m.mission) === mission);
    if (missionIndex < 0) return [];
    const [dilemma] = underMissionRun(table, missionIndex, [took]);
    return [overcomeEvent(dilemma, missionIndex, 'exchanged')];
  });
}

// The card `name` among `cards`, the last such card, with its instance id; by name alone where they no longer hold it.
function heldCard(cards: CardInstance[], name: string): GameEventCard {
  const found = cards.filter((c) => nameOf(c) === name);
  const last = found[found.length - 1];
  return last ? { id: last.id, name } : { name };
}

const exchangedEvent = (
  original: GameEventCard[],
  replacement: GameEventCard[],
  originalPlace: ExchangePlace['kind'],
  replacementPlace: ExchangePlace['kind'],
): GameEventOf<'exchanged'> => ({ kind: 'exchanged', original, replacement, originalPlace, replacementPlace });

/**
 * The exchanges of an effect's records (#2303): one `exchanged` for each record of the verb `exchange`, read back from
 * the shape its pair of places writes (`game/instructions/exchange/run.ts`), with each card found at the place it went to. A record of
 * no exchange (no card on a side, or skipped) gives none.
 */
export function exchangedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const under = table.missions.flatMap((m) => m.underMission ?? []);
  const onTableCards = locatedCards(table)
    .filter(onTable)
    .map((f) => f.instance);
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    switch (s.step) {
      case 'exchangeDilemma':
        // The Trial Never Ended: the faced dilemma to the top of the dilemma pile, its top card beneath the mission.
        return typeof s.card === 'string' && typeof s.took === 'string'
          ? [exchangedEvent([heldCard(table.dilemmaPile, s.card)], [heldCard(under, s.took)], 'eventDilemma', 'dilemmaPileTop')]
          : [];
      case 'exchangeFacedDilemma':
        // Telle Macet's Aide: the dilemma about to be faced beneath the mission, the dual one on top of the stack.
        return typeof s.card === 'string' && typeof s.took === 'string'
          ? [exchangedEvent([heldCard(under, s.card)], [heldCard(table.dilemmaStack, s.took)], 'eventDilemma', 'beneathMission')]
          : [];
      case 'exchangeBeneath':
        // Ishka Moogie (#3042): the top card of the draw deck beneath the mission, the card from beneath it on top.
        if (s.from === 'drawDeckTop')
          return typeof s.card === 'string' && typeof s.took === 'string'
            ? [exchangedEvent([heldCard(under, s.card)], [heldCard(table.drawDeck.slice(0, 1), s.took)], 'drawDeckTop', 'beneathMission')]
            : [];
        // The trigger's card from beneath a mission into the core, the core card beneath the mission (#2568).
        return typeof s.card === 'string' && typeof s.took === 'string'
          ? [exchangedEvent([heldCard(table.core, s.card)], [heldCard(under, s.took)], 'sourceCard', 'core')]
          : [];
      case 'exchangeDiscard':
        if (typeof s.card !== 'string' || typeof s.took !== 'string') return [];
        // Ke Hovath The Sirah (#3043): the hand card to the discard pile, the discard pile's into the hand.
        if (s.into === 'hand')
          return [exchangedEvent([heldCard(table.discard, s.card)], [heldCard(table.hand, s.took)], 'hand', 'discardPile')];
        // Borum Selfless Hero (#3043): the ability's own card to the discard pile, the discard pile's into its place.
        if (s.into === 'play')
          return [exchangedEvent([heldCard(table.discard, s.card)], [heldCard(onTableCards, s.took)], 'thisCard', 'discardPile')];
        // Orb of Prophecy and Change (#2955): the personnel present to the discard pile, the discard pile's into the attempt.
        return typeof s.card === 'string' && typeof s.took === 'string'
          ? [exchangedEvent([heldCard(table.discard, s.card)], [heldCard(onTableCards, s.took)], 'commandedPersonnel', 'discardPile')]
          : [];
      case 'exchangeTop':
        // Yelgrun Blunt Negotiator (#3055): the hand on the bottom of the draw deck; the cards taken are not named.
        if (Array.isArray(s.hand))
          return s.hand.length
            ? [
                exchangedEvent(
                  s.hand.map((name) => heldCard(table.drawDeck, name)),
                  [],
                  'hand',
                  'drawDeckBottom',
                ),
              ]
            : [];
        // Seven of Nine Efficient Analyst: the hand card on top of the draw deck; the card taken is not named.
        return typeof s.card === 'string' ? [exchangedEvent([heldCard(table.drawDeck, s.card)], [], 'hand', 'drawDeckTop')] : [];
      case 'exchange':
        // Vidiian Organ Bank, The Crossing: the commanded personnel to the hand, or the discard pile, and the hand's in.
        return typeof s.fromTable === 'string' && typeof s.fromHand === 'string'
          ? [
              exchangedEvent(
                [heldCard(s.replaced ? table.discard : table.hand, s.fromTable)],
                [heldCard(onTableCards, s.fromHand)],
                'commandedPersonnel',
                'hand',
              ),
            ]
          : [];
      case 'fromDiscard': {
        // Observation Drone: the discard pile's cards into the draw deck, as many of the draw deck to the discard pile.
        const cards = names(s.cards);
        const fromDeck = names(s.fromDeck);
        return s.fromDeck !== undefined && cards.length && fromDeck.length
          ? [
              exchangedEvent(
                cards.map((n) => heldCard(table.drawDeck, n)),
                fromDeck.map((n) => heldCard(table.discard, n)),
                'discardPile',
                'drawDeck',
              ),
            ]
          : [];
      }
      default:
        return [];
    }
  });
}

/**
 * The examines and reveals of an effect's records (#2307): one `cardsExamined` for each record of the verb `examine`, one
 * `cardsRevealed` for each of `reveal`, read back from the shape its selector writes (`game/instructions/examine.ts`,
 * `game/instructions/reveal.ts`). An examine's event counts the cards shown and names none (#1561); a reveal's names
 * them, each found in the hand where it still is.
 * A skipped record gives none.
 */
export function shownEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    switch (s.step) {
      case 'examine': {
        // The top of the draw deck: the cards taken, and those placed on the bottom or the top.
        const count = names(s.taken).length + (typeof s.bottom === 'number' ? s.bottom : 0) + (typeof s.top === 'number' ? s.top : 0);
        // A reveal of the top of the draw deck (#2619, You Could Be Invaluable): its cards named, wherever they went.
        if (s.revealed !== undefined)
          return [{ kind: 'cardsRevealed', from: 'drawDeckTop', cards: names(s.revealed).map((name): GameEventCard => ({ name })) }];
        // The dilemma pile (#2567): `ExamineOf` has no selector of its bottom, so either end reads as an examine of the pile.
        return [{ kind: 'cardsExamined', from: s.dilemmaPile ? 'dilemmaPileTop' : 'drawDeckTop', count }];
      }
      case 'examineStack':
        return [{ kind: 'cardsExamined', from: 'dilemmaStack', count: typeof s.count === 'number' ? s.count : 0 }];
      case 'examineUnchosen':
        return [{ kind: 'cardsExamined', from: 'unchosenDilemmas', count: typeof s.count === 'number' ? s.count : 0 }];
      case 'revealHand': {
        // Each name takes the next card of the hand of that name, so two copies are two cards.
        const left = [...table.hand];
        const cards = names(s.cards).map((name): GameEventCard => {
          const at = left.findIndex((c) => nameOf(c) === name);
          return at < 0 ? { name } : { id: left.splice(at, 1)[0].id, name };
        });
        return [{ kind: 'cardsRevealed', from: 'hand', cards }];
      }
      case 'revealTop':
        // The top of the draw deck (#2874, Rata Profiteer), by name: the cards stay where they were.
        return [{ kind: 'cardsRevealed', from: 'drawDeckTop', cards: names(s.cards).map((name) => ({ name })) }];
      case 'revealDilemmas':
        // The top of the dilemma pile (#2308, Joachim), by name: the cards removed this way have left it, the rest are
        // shuffled in. Field Studies' (#2548): the cards beneath its mission have left it, the rest stay on top.
        return [{ kind: 'cardsRevealed', from: 'dilemmaPileTop', cards: names(s.cards).map((name) => ({ name })) }];
      default:
        return [];
    }
  });
}

/**
 * The stops and unstops of an effect's records (#2315, #2347): one `stopped` for each record of the verb stop
 * (`game/instructions/stop.ts`), not by a dilemma, as a player's stop gives it (`stoppedByPlayer`); one `unstopped` for each record
 * of the verb unstop, each personnel found on the table. A record that stopped or unstopped no one, or skipped, gives
 * none.
 */
export function stoppedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    if (s.step === 'stopUsers') return stoppedByPlayer(table, names(s.cards));
    const cards = s.step === 'unstop' ? names(s.cards) : [];
    return cards.length ? [{ kind: 'unstopped', cards: namedCards(table, cards, onTable) }] : [];
  });
}

/**
 * The draws of an effect's records (#2355, `game/draw.ts`), in the order of the records: one `drew` for each record of the
 * verb draw that drew a card, as the manual Draw gives it: a `draw` record by its `count`, and the `drew` of a stage whose
 * draw came after its first step. A draw of no card (an empty draw deck, an up-to draw of 0), or skipped, gives none.
 */
export function drewEventsOf(effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const drew = (count: unknown): GameEvent[] => (typeof count === 'number' && count > 0 ? [{ kind: 'drew', count }] : []);
  return steps.flatMap((s): GameEvent[] => (!s || 'skipped' in s ? [] : [...(s.step === 'draw' ? drew(s.count) : []), ...drew(s.drew)]));
}

/**
 * A place on a headquarters mission (#2547, #2548): the cards in the away team of the mission, or aboard the ship, the
 * record names. A place of no card gives none.
 */
function atHeadquartersEvents(table: TableState, s: { cards?: unknown; mission?: unknown; ship?: unknown }): GameEvent[] {
  const cards = names(s.cards);
  const slot = !cards.length
    ? -1
    : typeof s.ship === 'string'
      ? table.missions.findIndex((m) => m.ships.some((sh) => nameOf(sh) === s.ship))
      : table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission);
  if (slot < 0) return [];
  const group =
    typeof s.ship === 'string'
      ? table.missions[slot].ships.filter((sh) => nameOf(sh) === s.ship).flatMap((sh) => sh.crew ?? [])
      : table.missions[slot].awayTeam;
  return [{ kind: 'placed', cards: cards.map((n) => heldCard(group, n)), to: 'headquarters', missionIndex: slot }];
}

/**
 * The places of an effect's records (#2316): one `placed` for each record of the verb place (`game/instructions/place/`), read back
 * from the shape its selector and destination write, with each card found at the place it went to. A record of no
 * place (no card, no mission, or skipped) gives none.
 */
export function placedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    // Rescue Captives (#2548): the place after the discard of the record's lead.
    if (s.placedAtHeadquarters) return atHeadquartersEvents(table, s.placedAtHeadquarters);
    // Zek The Grand Nagus (#3042): the revealed card beneath the mission the record names, after the reveal of its lead.
    if (s.placedBeneath) {
      const { cards, mission } = s.placedBeneath;
      const slot = table.missions.findIndex((m) => m.mission && nameOf(m.mission) === mission);
      return slot >= 0
        ? [
            {
              kind: 'placed',
              cards: cards.map((n) => heldCard(table.missions[slot].underMission, n)),
              to: 'beneathMission',
              missionIndex: slot,
            },
          ]
        : [];
    }
    switch (s.step) {
      case 'beneath': {
        // Oo-mox: the trigger's card beneath the mission the record names.
        const slot = typeof s.mission === 'string' ? table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission) : -1;
        return slot >= 0 && typeof s.card === 'string'
          ? [{ kind: 'placed', cards: [heldCard(table.missions[slot].underMission, s.card)], to: 'beneathMission', missionIndex: slot }]
          : [];
      }
      case 'dilemmasBeneath':
      case 'cardsBeneath': {
        // A British Tar (#2644): the top of the dilemma pile beneath the mission the record names. Obol, Kol (#2909): a
        // card of the hand or of the draw deck.
        const cards = names(s.cards);
        const slot =
          typeof s.mission === 'string' && cards.length
            ? table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission)
            : -1;
        return slot >= 0
          ? [
              {
                kind: 'placed',
                cards: cards.map((n) => heldCard(table.missions[slot].underMission, n)),
                to: 'beneathMission',
                missionIndex: slot,
              },
            ]
          : [];
      }
      case 'overcomeToPile':
        // Shran In Archer's Debt: the overcome dilemma on the bottom of the dilemma pile.
        return typeof s.card === 'string'
          ? [{ kind: 'placed', cards: [heldCard(table.dilemmaPile, s.card)], to: 'dilemmaPileBottom' }]
          : [];
      case 'fromBotBrig': {
        // Akritirian Detention Facility (#2318): the personnel of the bot's brig aboard the ship the record names.
        const cards = names(s.cards);
        const slot =
          typeof s.ship === 'string' && cards.length ? table.missions.findIndex((m) => m.ships.some((sh) => nameOf(sh) === s.ship)) : -1;
        if (slot < 0) return [];
        const crew = table.missions[slot].ships.filter((sh) => nameOf(sh) === s.ship).flatMap((sh) => sh.crew ?? []);
        return [{ kind: 'placed', cards: cards.map((n) => heldCard(crew, n)), to: 'aboardShipHere', missionIndex: slot }];
      }
      case 'place': {
        // Geordi La Forge Battleship Engineer (#2021, #2347): the cost's ship on the ship row of the mission the record
        // names. A place of no ship gives none.
        const slot =
          typeof s.ship === 'string' && typeof s.mission === 'string'
            ? table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission)
            : -1;
        return slot >= 0
          ? [{ kind: 'placed', cards: [heldCard(table.missions[slot].ships, s.ship!)], to: 'shipRow', missionIndex: slot }]
          : [];
      }
      case 'atHeadquarters':
        // Common Ground (#2547): the cards of the hand.
        return atHeadquartersEvents(table, s);
      case 'revealDilemmas': {
        // Field Studies (#2548): the revealed dilemmas beneath the mission the record names. Joachim's names none.
        const cards = names(s.beneath);
        const slot = cards.length ? table.missions.findIndex((m) => m.mission && nameOf(m.mission) === s.mission) : -1;
        return slot >= 0
          ? [
              {
                kind: 'placed',
                cards: cards.map((n) => heldCard(table.missions[slot].underMission, n)),
                to: 'beneathMission',
                missionIndex: slot,
              },
            ]
          : [];
      }
      case 'topOnThis':
      case 'unchosenOnThis':
      case 'handOnThis':
      case 'inPlayOnThis': {
        // Rule of Acquisition #102, Learning Curve, Storage Compartment, Heightened Perception (#2317): the cards on the
        // trigger's card in the core. Watch Dog's order (#2516): the cards of the hand on the order's card. Holding Cell (#2696): the cards from play on the
        // played event. A place of no card gives none.
        const names = Array.isArray(s.cards) ? s.cards.filter((n): n is string => typeof n === 'string') : [];
        const on = table.core.flatMap((c) => c.placedOn ?? []);
        return names.length ? [{ kind: 'placed', cards: names.map((n) => heldCard(on, n)), to: 'onThis' }] : [];
      }
      case 'inPlayToDiscard':
        // Genesis Planet (#2857): the cards of the planet, now in the discard pile.
        return s.cards.length
          ? [{ kind: 'placed', cards: namedCards(table, names(s.cards), (f) => f.place === 'discard'), to: 'discardPile' }]
          : [];
      case 'inPlayToDeck':
        // Katherine Pulaski Chief Medical Officer (#2880): the personnel, now in the draw deck.
        return s.cards.length ? [{ kind: 'placed', cards: names(s.cards).map((n) => heldCard(table.drawDeck, n)), to: 'drawDeck' }] : [];
      case 'bottom': {
        // Miracle Working, Optimism (#2354): the cards of the hand on the bottom of the draw deck. The record keeps their
        // count alone, so they are the bottom cards of the deck, in the order placed, each by its id. A place of no card
        // gives none. William Gardner (#2909): on its top, the top cards.
        const count = isIndex(s.count) ? Math.min(s.count, table.drawDeck.length) : 0;
        const cards = s.top ? table.drawDeck.slice(0, count) : table.drawDeck.slice(-count);
        return count
          ? [{ kind: 'placed', cards: cards.map((c) => ({ id: c.id, name: nameOf(c) })), to: s.top ? 'drawDeckTop' : 'drawDeckBottom' }]
          : [];
      }
      case 'fromDiscard': {
        // Three of Nine Tactician Drone, Duranja (#2359): the picked cards of the discard pile in the draw deck, or on its
        // top, or on its bottom (#2402). Not an exchange (`fromDeck`, Observation Drone) nor a take into the hand (`takenEventsOf`). The take of
        // Elder T'Pol's cards removed from the game (#2360) wrote the same shape into the draw deck, so it gives it too. A
        // pick of 0 gives none.
        const cards = names(s.cards);
        // Accession (#2401): into the attempting group, found in the away teams and crews.
        if (s.to === 'attempt') {
          const groups = table.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((sh) => sh.crew ?? [])]);
          return cards.length ? [{ kind: 'placed', cards: cards.map((n) => heldCard(groups, n)), to: 'joinsAttempt' }] : [];
        }
        // The cards a prevent of a take into the hand placed instead (#2439, Emanations), on the bottom of the draw deck.
        const prevented = s.to === 'hand' && s.prevented ? names(s.prevented.cards) : [];
        if (prevented.length) return [{ kind: 'placed', cards: prevented.map((n) => heldCard(table.drawDeck, n)), to: 'drawDeckBottom' }];
        // Second Breakfast (#2657), Sarek Logical Being (#2912): dilemmas returned to the bottom of the dilemma pile.
        if (s.to === 'dilemmaPileBottom')
          return cards.length ? [{ kind: 'placed', cards: cards.map((n) => heldCard(table.dilemmaPile, n)), to: 'dilemmaPileBottom' }] : [];
        return s.fromDeck === undefined && s.to !== 'hand' && s.to !== 'discardPile' && cards.length
          ? [
              {
                kind: 'placed',
                cards: cards.map((n) => heldCard(table.drawDeck, n)),
                to: s.to === 'deckTop' ? 'drawDeckTop' : s.to === 'deckBottom' ? 'drawDeckBottom' : 'drawDeck',
              },
            ]
          : [];
      }
      default:
        return [];
    }
  });
}

/**
 * The takes into the hand of an effect's records (#2360, `game/instructions/take.ts`): one `taken` for each `fromDiscard` record with
 * `to: 'hand'`, the cards of the discard pile, or of the bot's brig (`fromBotBrig`), each found in the hand, where it
 * went revealed; and for each with `to: 'discardPile'` (#2879), the cards removed from the game, found in the discard
 * pile. A take of no card, or skipped, gives none.
 */
export function takenEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'fromDiscard' || (s.to !== 'hand' && s.to !== 'discardPile')) return [];
    const cards = names(s.cards);
    const to = s.to;
    return cards.length ? [{ kind: 'taken', cards: cards.map((n) => heldCard(to === 'hand' ? table.hand : table.discard, n)), to }] : [];
  });
}

/**
 * The destroys, discards and kills of an effect's records (#2329, `game/toDiscardPile.ts`), in the order of the records:
 * one `destroyed` for each `destroy` record that names a card (Sickbay's own card, and the events in play the player
 * picked, #2347), each found in the discard pile; one `discarded` for each record with a discard of the top of the draw
 * deck (`discardedTop`, Quintessence), by count, with its cards where the record names them (#2958,
 * `discardedTopCards`, or a stage's lead discard `fromTop`); one `discarded` from the `hand` for each `discard` record that names
 * a card (#2353, the hand's pick, `discardFromHand`), and for each record's `discardedAtRandom` (#2531), each found in
 * the discard pile; and one `killed` for each random
 * kill (`killRandom`, Empok Nor), each picked kill of an order (`kill`, #2696) and each kill an option's cost paid (`option`,
 * #2865), not by a dilemma. A record that moved no card, or skipped, gives none.
 */
export function discardPileEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const inDiscard = (f: Located): boolean => f.place === 'discard';
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    const cards = names((s as { cards?: unknown }).cards);
    // Disruptive Presence's random discard after the stage's lead (#2531).
    const atRandom = names(s.discardedAtRandom);
    // A stage's lead discard of the top of the draw deck (#2958), not of the hand.
    const fromTop = s.step === 'discard' && 'fromTop' in s && s.fromTop === true;
    return [
      ...(s.step === 'destroy' && cards.length
        ? [
            {
              kind: 'destroyed' as const,
              cards: namedCards(table, cards, inDiscard),
              // The cards on them (#2959), which went to the discard pile with them.
              ...('placedOn' in s && Array.isArray(s.placedOn)
                ? { placedOn: s.placedOn.map((on) => namedCards(table, names(on), inDiscard)) }
                : {}),
            },
          ]
        : []),
      // The names of the top's cards (#2958), found in the discard pile, where a record has them.
      ...(typeof s.discardedTop === 'number' && s.discardedTop > 0
        ? [
            {
              kind: 'discarded' as const,
              from: 'drawDeckTop' as const,
              count: s.discardedTop,
              ...(names(s.discardedTopCards).length ? { cards: namedCards(table, names(s.discardedTopCards), inDiscard) } : {}),
            },
          ]
        : []),
      ...(fromTop && cards.length
        ? [{ kind: 'discarded' as const, from: 'drawDeckTop' as const, cards: namedCards(table, cards, inDiscard), count: cards.length }]
        : []),
      // Edward Jellico Brusque Martinet (#3053): the revealed cards of the top a reveal discarded.
      ...(s.step === 'revealTop' && names(s.discarded).length
        ? [
            {
              kind: 'discarded' as const,
              from: 'drawDeckTop' as const,
              cards: namedCards(table, names(s.discarded), inDiscard),
              count: names(s.discarded).length,
            },
          ]
        : []),
      ...(s.step === 'discard' && cards.length && !fromTop
        ? [
            {
              kind: 'discarded' as const,
              from: 'hand' as const,
              cards: namedCards(table, cards, inDiscard),
              count: cards.length,
            },
          ]
        : []),
      ...(atRandom.length
        ? [
            {
              kind: 'discarded' as const,
              from: 'hand' as const,
              cards: namedCards(table, atRandom, inDiscard),
              count: atRandom.length,
            },
          ]
        : []),
      ...(s.step === 'kill' && cards.length
        ? [{ kind: 'killed' as const, cards: namedCards(table, cards, inDiscard), byDilemma: false }]
        : []),
      ...(s.step === 'killRandom' && cards.length
        ? [{ kind: 'killed' as const, cards: namedCards(table, cards, inDiscard), byDilemma: false }]
        : []),
      // Alice 471 (#2865): the kill of herself an option's cost paid.
      ...(s.step === 'option' && names(s.killed).length
        ? [{ kind: 'killed' as const, cards: namedCards(table, names(s.killed), inDiscard), byDilemma: false }]
        : []),
    ];
  });
}

/**
 * The removals from the game of an effect's records (#2297, `game/instructions/removeFromGame.ts`), in the order of the records: one
 * `removedFromGame` for each record that removed a card, with the selector it came from, read from the shape it wrote:
 * a `remove` with `removed` (the player's pick), a `remove` with `cards` (the top of the dilemma pile), and the `removed`
 * of a reveal's `revealDilemmas` record (the cards revealed this way). Each card is found in the discard pile, flagged.
 * A record that removed no card, or skipped, gives none.
 */
export function removedFromGameEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const removed = table.discard.filter((c) => c.removedFromGame);
  const event = (from: RemoveOf['kind'], cards: string[]): GameEvent[] =>
    cards.length ? [{ kind: 'removedFromGame', from, cards: cards.map((n) => heldCard(removed, n)) }] : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    if (s.step === 'remove') {
      // The resolving event's own removal (#2545) names no card: its entry's end is the event's.
      if ('thisEvent' in s) return [];
      // Bajoran Gratitude Festival's pick of the discard pile (#2543).
      // Warrior's Resolve's card of the discard pile at random (#2689).
      // Cultist Attack's each interrupt of the discard pile (#2639).
      if ('fromDiscard' in s)
        return event(s.atRandom ? 'randomFromSource' : s.each ? 'eachFromSource' : 'pickedFromSource', names(s.fromDiscard));
      // Ambitious Intellect's dilemma of the `aboutToReturn` event (#2637).
      if ('eventDilemma' in s) return event('eventDilemma', names([s.removed]));
      // A trigger's own card (#2457, Annexation Drone).
      if ('ownCard' in s) return event('sourceCard', names(s.ownCard));
      return 'removed' in s ? event('pickedDilemma', names([s.removed])) : event('dilemmaPileTop', names(s.cards));
    }
    if (s.step === 'revealDilemmas') return event('revealedThisWay', names(s.removed));
    // The cost of an option (#2822, Sha Ka Ree's ship of the discard pile).
    if (s.step === 'option') return event('pickedFromSource', names(s.removed));
    // Borum Selfless Hero (#3043): the order's own card, after its exchange.
    if (s.step === 'exchangeDiscard') return event('thisCard', names(s.removed));
    return [];
  });
}

/**
 * The returns of an effect's records (#2553, `game/instructions/return.ts`): one `returned` for each `return` record that names a
 * card, each found in the hand. A return of no card, or skipped, gives none.
 */
export function returnedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'return') return [];
    const cards = names(s.cards);
    return cards.length ? [{ kind: 'returned', cards: cards.map((n) => heldCard(table.hand, n)), to: 'hand' }] : [];
  });
}

/**
 * The verb gain of a trigger's, an order's or a play's `modify` (#2956): one `skillGained` for each card and each skill a
 * `modify` record gave it, the card found on the table, as an attempt ability's gain gives (#2331). Parek Privileged
 * Legate's "When this personnel gains a skill" hears both. A change of numbers or keywords alone, or skipped, gives none.
 */
export function skillGainedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'modify') return [];
    const gained = names(s.skills);
    return names(s.cards).flatMap((n) => skillGainedOf(table, namedCard(table, n, onTable), gained));
  });
}

// The levels of `skill` the personnel `id` has on the table now (#2974): printed, given by the table (`skillsGainedOf`)
// and gained for a time (`timedSkillsOf`), as `skillsNowOf` reads them.
function skillLevelsNowOf(table: TableState, id: string | undefined, skill: string): number {
  const card = id === undefined ? undefined : findInstanceAnywhere(table, id)?.instance;
  if (!card) return 0;
  const { view } = tableReadOf(table);
  const key = skill.toLowerCase();
  const count = (skills: string[]) => skills.filter((k) => k.toLowerCase() === key).length;
  const levels = [...skillLevelsOf(card.card?.skills), ...skillsGainedOf(view, modifierCardOf(card)), ...timedSkillsOf(view, card.id)];
  // A level its own text makes it lose (#2837).
  return Math.max(0, count(levels) - count(skillsLostOf(view, modifierCardOf(card))));
}

// One `skillGained` for each skill of `gained` (a skill once per level), of the card `card` (#2331, #2956). The card had
// the skill already (#2974) when it has more levels of it on the table now than the gain gave.
export const skillGainedOf = (table: TableState, card: GameEventCard, gained: string[]): GameEvent[] =>
  [...new Set(gained)].map((skill) => ({
    kind: 'skillGained' as const,
    cards: [card],
    skill,
    ...(skillLevelsNowOf(table, card.id, skill) > gained.filter((k) => k === skill).length ? { alreadyHad: true as const } : {}),
  }));

/**
 * The removals of damage of an effect's records (#2297, `game/instructions/removeDamage.ts`): one `damageRemoved` for each
 * `removeDamage` record that names a card, found where it went (the discard pile, or the dilemma pile for a dilemma),
 * with the ship it left, found on a ship row. A removal of no card, or skipped, gives none.
 */
export function damageRemovedEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'removeDamage' || typeof s.card !== 'string') return [];
    const toPile = s.to === 'dilemmaPile';
    const ship = typeof s.ship === 'string' ? { ship: namedCard(table, s.ship, (f) => f.place === 'shipRow') } : {};
    return [
      {
        kind: 'damageRemoved',
        cards: [heldCard(toPile ? table.dilemmaPile : table.discard, s.card)],
        ...ship,
        to: toPile ? 'dilemmaPileBottom' : 'discard',
      },
    ];
  });
}

// The words of a `placed` on a card, `on <card>` (`placeDownloaded`).
const ON_CARD = /^on /;

// Where a download's record says its cards went (#2358): its `placed`, or none for the hand or, when the entry played
// them from the draw deck, aboard. Undefined for a `placed` no download writes.
function downloadedTo(placed: unknown, played: boolean): DownloadedTo | undefined {
  if (placed === undefined) return played ? 'aboard' : 'hand';
  if (typeof placed !== 'string') return undefined;
  if (placed === ON_TOP_OF_THE_DRAW_DECK) return 'drawDeckTop';
  if (placed === INTO_ITS_AWAY_TEAM) return 'awayTeam';
  if (placed === 'in the core') return 'core';
  if (placed === 'in the discard pile') return 'discardPile';
  if (placed === INTO_THE_HAND) return 'hand';
  if (placed.startsWith('beneath ')) return 'beneathMission';
  if (placed.startsWith('aboard ')) return 'aboard';
  if (placed.startsWith('present with ')) return 'presentWith';
  if (ON_CARD.test(placed)) return 'on';
  return undefined;
}

/**
 * The downloads of an effect's records (#2357, #2358, the verb download, `game/download.ts`), in the order of the
 * records, read from the shape the kind wrote, each card found where it went: a `download` with `copyOf` (#1746), or
 * with no `placed` and none of its cards in `played`, into the hand; `placed: 'on top of the draw deck'` onto the draw
 * deck; `'into its away team'` into the away team of a mission's spend (#2098); `'aboard <ship>'` into that ship's crew;
 * `'in the core'`, `'in the discard pile'`, `'on <card>'` and `'present with <card>'` to those places (`placeDownloaded`),
 * and a second card named by `discarded` (#2175, Kreetassa) to the discard pile. A download with `play` (#1811) writes
 * no `placed`, with the move of its play from the draw deck in the same entry: `played` names those cards, which went
 * aboard, and that move gives `played` too. A download of no card, to a place the record does not name, or skipped,
 * gives none.
 */
export function downloadedEventsOf(
  table: TableState,
  effect: PlayEffectRecord | null | undefined,
  played: ReadonlySet<string> = new Set(),
): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const event = (cards: GameEventCard[], to: DownloadedTo): GameEvent[] => [{ kind: 'downloaded', cards, to }];
  const anywhere = (n: string, pick: (f: Located) => boolean) => namedCard(table, n, pick);
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s || s.step !== 'download') return [];
    const where = (to: DownloadedTo, n: string): GameEventCard => {
      switch (to) {
        case 'hand':
          return heldCard(table.hand, n);
        case 'drawDeckTop':
          return heldCard(table.drawDeck, n);
        case 'awayTeam':
          return anywhere(n, (f) => f.place === 'awayTeam');
        case 'aboard':
          return anywhere(n, (f) => f.place === 'crew');
        case 'core':
          return heldCard(table.core, n);
        case 'discardPile':
          return heldCard(table.discard, n);
        case 'presentWith':
          return anywhere(n, onTable);
        case 'on':
          return anywhere(n, (f) => f.on === String(s.placed).replace(ON_CARD, ''));
        case 'beneathMission':
          return heldCard(
            table.missions.flatMap((m) => m.underMission),
            n,
          );
      }
    };
    const all = names(s.cards);
    if (!all.length) return [];
    if (typeof s.copyOf === 'string')
      return event(
        all.map((n) => heldCard(table.hand, n)),
        'hand',
      );
    if (Array.isArray(s.placeEach)) {
      // Call of the Nagus (#2538): each card to its own place, in the order of `cards`.
      const each = s.placeEach;
      return all.flatMap((n, i) => {
        const to = downloadedTo(each[i], false);
        return to ? event([where(to, n)], to) : [];
      });
    }
    const discarded = typeof s.discarded === 'string' && all.length > 1 && all[all.length - 1] === s.discarded ? [s.discarded] : [];
    const cards = discarded.length ? all.slice(0, -1) : all;
    const rest = discarded.length
      ? event(
          discarded.map((n) => heldCard(table.discard, n)),
          'discardPile',
        )
      : [];
    const to = downloadedTo(
      s.placed,
      cards.some((n) => played.has(n)),
    );
    if (!to) return [];
    return [
      ...event(
        cards.map((n) => where(to, n)),
        to,
      ),
      ...rest,
    ];
  });
}

/**
 * The shuffles of an effect's records (#2356, the verb shuffle, `game/instructions/shuffle.ts`), in the order of the records, read
 * from the shape the kind wrote: a `shuffle` with `hand` shuffled the hand into the draw deck; the tail `shuffled` the
 * draw deck alone, read on a `download` as the log reads it (shuffled unless `shuffled` is false, as every download
 * before #1863 was); the tail `dilemmaPileShuffled`, and a `revealDilemmas` record (#2308, Joachim), whose own record
 * names the shuffle of its pile, the dilemma pile. A skipped stage gives none.
 */
export function shuffledEventsOf(effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    const withHand = s.step === 'shuffle' && isIndex(s.hand);
    const drawDeck = withHand || (s.step === 'download' ? s.shuffled !== false : s.shuffled === true);
    // Field Studies' reveal (#2548), with `beneath`, shuffles no pile; nor does one that leaves the cards in place (#2645).
    const dilemmaPile = s.dilemmaPileShuffled === true || (s.step === 'revealDilemmas' && s.beneath === undefined && s.inPlace !== true);
    return [
      ...(drawDeck ? [{ kind: 'shuffled' as const, pile: 'drawDeck' as const, withHand }] : []),
      ...(dilemmaPile ? [{ kind: 'shuffled' as const, pile: 'dilemmaPile' as const, withHand: false }] : []),
    ];
  });
}

/**
 * The combats of an effect's records (#2649, `game/combat.ts`): a `combatBegan` for each begin, with the personnel it
 * involved by instance id; a `combatResult` for each result; and a `combatEnded` for each end, followed by the
 * `stopped` of the involved personnel it stopped, not by a dilemma. An engagement's records (#2650) give
 * `engagementBegan`, `engagementResult` and `engagementEnded` instead, with its ships.
 */
export function combatEventsOf(table: TableState, effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  let begin: { missionIndex: number; ships: GameEventCard[] | null; personnel: GameEventCard[] } | null = null;
  return steps.flatMap((s): GameEvent[] => {
    if (!s || 'skipped' in s) return [];
    if (s.step === 'combat' && 'involved' in s) {
      const ids = names(s.involved);
      const cards = names(s.cards);
      const personnel = ids.map((id, i) => ({ id, name: cards[i] ?? '' }));
      if (Array.isArray(s.ships)) {
        // The ships by instance id, named as the table names them (the begun one as the record does).
        const ships = names(s.ships).map((id, i) => {
          const found = findInstanceAnywhere(table, id)?.instance;
          return { id, name: i === 0 && s.ship ? s.ship : found ? nameOf(found) : '' };
        });
        begin = { missionIndex: s.missionIndex, ships, personnel };
        return [{ kind: 'engagementBegan', missionIndex: s.missionIndex, ships, personnel }];
      }
      begin = { missionIndex: s.missionIndex, ships: null, personnel };
      // The ship by the crew it holds, not by its name, which two ships can share.
      const shipId = s.ship
        ? table.missions[s.missionIndex]?.ships.find((sh) => (sh.crew ?? []).some((c) => ids.includes(c.id)))?.id
        : undefined;
      return [{ kind: 'combatBegan', missionIndex: s.missionIndex, ...(shipId ? { shipId } : {}), personnel }];
    }
    if (s.step === 'combatResult' && 'result' in s) {
      const { missionIndex, result, total, opponent } = s;
      // The involved cards (#2651), "When you win combat … involving two of your personnel …": the record's, or, in a
      // save from before it, the begin's of the same effect.
      const ids = names(s.involved);
      const cards = names(s.cards);
      const personnel = s.involved ? ids.map((id, i) => ({ id, name: cards[i] ?? '' })) : (begin?.personnel ?? []);
      if (!s.engagement) return [{ kind: 'combatResult', missionIndex, result, total, opponent, personnel }];
      const ships = s.ships
        ? names(s.ships).map((id) => {
            const found = findInstanceAnywhere(table, id)?.instance;
            return { id, name: found ? nameOf(found) : '' };
          })
        : (begin?.ships ?? []);
      return [{ kind: 'engagementResult', missionIndex, result, total, opponent, ships, personnel }];
    }
    if (s.step === 'combatEnd' && 'missionIndex' in s) {
      // The begin's cards, or, for an end in an entry of its own, those it stopped.
      const stopped = names(s.cards);
      if (s.engagement) {
        const all = namedCards(table, stopped, onTable);
        const ships = begin?.ships ?? all.filter((c) => !!c.id && findInstanceAnywhere(table, c.id)?.instance.card?.type === 'ship');
        const personnel = begin?.ships ? begin.personnel : all.filter((c) => !ships.some((sh) => sh.id === c.id));
        return [{ kind: 'engagementEnded', missionIndex: s.missionIndex, ships, personnel }, ...stoppedByPlayer(table, stopped)];
      }
      const personnel = begin?.personnel ?? namedCards(table, stopped, onTable);
      return [{ kind: 'combatEnded', missionIndex: s.missionIndex, personnel }, ...stoppedByPlayer(table, stopped)];
    }
    return [];
  });
}

/**
 * The events of an effect's records: its draws (#2355), its exchanges (#2303), its examines and reveals (#2307), its
 * stops and unstops (#2315, #2347), its places (#2316), its takes into the hand (#2360), its destroys, discards and
 * kills (#2329), its returns to the hand (#2553), its removals from the game and of damage (#2297), its downloads (#2357), then its shuffles (#2356).
 * `played` names the cards the entry played from the draw deck, a download with `play`.
 */
const effectRecordEventsOf = (
  table: TableState,
  effect: PlayEffectRecord | null | undefined,
  played?: ReadonlySet<string>,
): GameEvent[] => [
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

// The dilemma a 3.b prevent overcame before it was revealed (#2186, James T. Kirk Original Thinker), beneath the
// attempted mission, prevented by the trigger's card, as a 3.d prevent's Resolve gives it.
export function unrevealedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const steps = Array.isArray(entry.effect?.steps) ? entry.effect.steps : [];
  return steps.flatMap((s) => {
    if (
      s?.step !== 'unrevealedDilemma' ||
      'skipped' in s ||
      s.to !== 'overcome' ||
      typeof s.card !== 'string' ||
      typeof s.mission !== 'string'
    )
      return [];
    const { card, mission } = s;
    const missionIndex = table.missions.findIndex((m) => m.mission && nameOf(m.mission) === mission);
    if (missionIndex < 0) return [];
    const [dilemma] = underMissionRun(table, missionIndex, [card]);
    return [{ ...overcomeEvent(dilemma, missionIndex, 'faced'), prevented: String(entry.card ?? '') }];
  });
}

// The events of a dilemma's Resolve: the Resolve, then each stop, kill, brig and take of command of its ops. An entry in progress
// (#2069), whose dilemma has actions left, gives only the stops, kills and brigs applied so far, so the step stays in
// the facing of the dilemma until its last action applies. Its first event is the moment it stopped at (#2075), while
// the table still faces its dilemma, so the "When … facing a dilemma" offers keep one address through its parts.
export function resolvedEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' }>): GameEvent[] {
  const facing = entry.progress ? facingDilemmaEventOf(table) : null;
  const events: GameEvent[] = entry.progress
    ? facing && facing.kind === 'facingDilemma' && facing.dilemma.id === entry.dilemmaId
      ? [facing]
      : []
    : [{ kind: 'dilemmaResolved', dilemma: { name: String(entry.dilemma ?? '') } }];
  return [...events, ...partEvents(table, entry)];
}

/**
 * The stop, kill and brig events of a `dilemmaContinued` entry (#2166): the parts of a dilemma recorded after another
 * entry came between them and its `dilemmaResolved` entry. The continuation follows that entry, whose offers stand
 * through it (`lastActionEntry`), so `pendingTriggersOf` adds these after the entry's own events. Shran In Archer's
 * Debt's stop by Command Decisions lands there once a Pass came between the choice and the stop.
 */
export function continuedEventsOf(table: TableState, entry: RecordEntry): GameEvent[] {
  return entry.kind === 'dilemmaContinued'
    ? withAttemptInProgress(table, partEvents(table, entry)).map((e) => ({ ...e, step: STEP_OF_EVENT[e.kind] }))
    : [];
}

// A stop while an attempt is in progress names it (#2643): the table after the entry still holds the attempt, which the
// end of the attempt has cleared before its fail's stop. A kill names it too (#2866, #2882): the personnel a
// dilemma killed stood in that group. A play names it too (#2950): K'rad's "When you play an interrupt, if this
// personnel is attempting a mission".
export function withAttemptInProgress(table: TableState, events: GameEvent[]): GameEvent[] {
  const { attempt } = table;
  if (!attempt) return events;
  const at = { missionIndex: attempt.missionIndex, ...(attempt.shipId ? { shipId: attempt.shipId } : {}) };
  return events.map((e) => (e.kind === 'stopped' || e.kind === 'killed' || e.kind === 'played' ? { ...e, attempt: at } : e));
}

// The stops, kills, brigs and takes of command of a dilemma's entry or its continuation, and the stops of the prevents nested in it.
function partEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' | 'dilemmaContinued' }>): GameEvent[] {
  const events: GameEvent[] = [];
  // The dilemma that did it (#2166), by the instance id the entry records; a save from before #2166 may name none.
  const dilemma = typeof entry.dilemmaId === 'string' ? { dilemma: { id: entry.dilemmaId, name: String(entry.dilemma ?? '') } } : {};
  for (const op of Array.isArray(entry.ops) ? entry.ops : []) {
    const cards = names(op?.cards);
    if (!cards.length) continue;
    if (op.op === 'stop') events.push({ kind: 'stopped', cards: namedCards(table, cards, onTable), byDilemma: true, ...dilemma });
    if (op.op === 'kill')
      events.push({
        kind: 'killed',
        cards: namedCards(table, cards, (f) => f.place === 'discard'),
        byDilemma: true,
        ...dilemma,
      });
    if (op.op === 'brig')
      events.push({
        kind: 'brigged',
        cards: namedCards(table, cards, (f) => f.place === 'brig'),
        byDilemma: true,
        ...dilemma,
      });
    // Only a take of command loses command (#2452): a stop does not (Glossary › stopped, p. 19). A Resolve plays the
    // bot's pile, so the cause is the bot's.
    if (op.op === 'takeCommand')
      events.push({
        kind: 'commandLost',
        cards: namedCards(table, cards, (f) => f.place === 'commanded'),
        byDilemma: true,
        ...dilemma,
        owner: 'bot',
      });
  }
  // A prevent used between the dilemma's actions nests here, with the stop (#2083) or the kill (#2617) it did instead.
  for (const use of Array.isArray(entry.uses) ? entry.uses : [])
    if ('prevented' in use)
      events.push(
        ...stoppedByPlayer(table, insteadStopped(use.prevented)),
        ...costKills(table, insteadKilled(use.prevented)),
        ...insteadRemoved(table, use.prevented),
      );
  // A dilemma's removal from the game (#2974, Karyn Archer Displaced Descendant), each card found in the discard pile,
  // flagged. After the others, so an older save's records keep their addresses.
  const removed = table.discard.filter((c) => c.removedFromGame);
  for (const op of Array.isArray(entry.ops) ? entry.ops : [])
    if (op?.op === 'remove' && names(op.cards).length)
      events.push({ kind: 'removedFromGame', from: 'dilemma', cards: names(op.cards).map((n) => heldCard(removed, n)) });
  return events;
}

// The kill of a cost of the player's own personnel, of a trigger (#2397, Bridge Officer's Test) or an order (#2618, Left
// with No Choice): the verb kill's event, by the player, not by the dilemma.
export const costKills = (table: TableState, killed: unknown): GameEvent[] =>
  names(killed).length ? [{ kind: 'killed', cards: namedCards(table, names(killed), (f) => f.place === 'discard'), byDilemma: false }] : [];

// The discard of the top of the draw deck of a cost (#2958), of an order, a trigger, an attempt ability or a play's choice
// (Type III Galor): the verb discard's event, with its
// cards, top first, found in the discard pile. It goes after the entry's other events, so an older save's records keep
// their addresses.
// An order's cost of several parts names them in its `parts`.
export function costTopDiscards(table: TableState, cost: unknown): GameEvent[] {
  const of = (r: unknown): string[] => (r && typeof r === 'object' ? names((r as { discardedTop?: unknown }).discardedTop) : []);
  const parts = cost && typeof cost === 'object' ? (cost as { parts?: unknown }).parts : undefined;
  const cards = [...of(cost), ...(Array.isArray(parts) ? parts.flatMap(of) : [])];
  return cards.length
    ? [{ kind: 'discarded', from: 'drawDeckTop', count: cards.length, cards: namedCards(table, cards, (f) => f.place === 'discard') }]
    : [];
}

// The discard from the hand of a cost (#2799), of an order, a trigger or an attempt ability: Goval's "discard an equipment
// or event card from hand", Tugat's "if you discard a ship from hand". "Discard means that the card comes from a player's
// hand or deck" (Play and Draw Cards › Important Game Terms, p. 9). The record's `discarded` names the cards, in a
// one-step record or any part of a list; the ability's own card, `own`, which a cost of "discard this card" names, is not
// one of them. It goes after the entry's other events, as `costTopDiscards` does.
export function costHandDiscards(table: TableState, cost: unknown, own: string): GameEvent[] {
  const of = (r: unknown): string[] => (r && typeof r === 'object' ? names((r as { discarded?: unknown }).discarded) : []);
  const parts = cost && typeof cost === 'object' ? (cost as { parts?: unknown }).parts : undefined;
  const cards = [...of(cost), ...(Array.isArray(parts) ? parts.flatMap(of) : [])].filter((n) => n !== own);
  return cards.length
    ? [{ kind: 'discarded', from: 'hand', count: cards.length, cards: namedCards(table, cards, (f) => f.place === 'discard') }]
    : [];
}

// The run of dilemmas `named` beneath the mission of slot `missionIndex`, the last such run, as a move appends them, each
// with its instance id; by name alone where the table no longer holds the run.
function underMissionRun(table: TableState, missionIndex: number, named: string[]): GameEventCard[] {
  const under = table.missions[missionIndex]?.underMission ?? [];
  for (let i = under.length - named.length; i >= 0; i--) {
    if (named.every((name, k) => nameOf(under[i + k]) === name)) return named.map((name, k) => ({ id: under[i + k].id, name }));
  }
  return named.map((name) => ({ name }));
}

const overcomeEvent = (
  dilemma: GameEventCard,
  missionIndex: number,
  how: GameEventOf<'dilemmaOvercome'>['how'],
): GameEventOf<'dilemmaOvercome'> => ({
  kind: 'dilemmaOvercome',
  dilemma,
  missionIndex,
  how,
});

/**
 * The overcomes of a bot's finished Resolve (#2168, part A of #2087): the dilemma, when it went beneath the attempted
 * mission, "if the Active Player has not been instructed to place it somewhere, it is overcome" (Rulebook v4, Glossary ›
 * attempting missions, 4.a, p. 16), with the personnel its ops killed and stopped and the card that prevented it; and,
 * for an overcome over the spend (#1760), each of the `restUnder` after it, "along with any remaining dilemmas" (2.
 * Execute Orders › Facing Dilemmas, p. 12). A dilemma in progress, placed on the mission, in the core or returned to the
 * pile gives none.
 */
export function resolvedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'dilemmaResolved' }>): GameEvent[] {
  if (entry.progress || typeof entry.went !== 'string' || !entry.went.startsWith('goes under ')) return [];
  const name = String(entry.dilemma ?? '');
  const snapshotId = table.attempt?.revealSnapshot?.dilemmaId;
  const slots = table.attempt ? [table.attempt.missionIndex] : table.missions.map((_, i) => i);
  // The slot and place of the dilemma beneath it: the snapshot's instance, else the last of its name.
  const found = slots
    .map((missionIndex) => {
      const under = table.missions[missionIndex]?.underMission ?? [];
      const byId = under.findIndex((c) => c.id === snapshotId);
      const at = byId >= 0 ? byId : under.findLastIndex((c) => nameOf(c) === name);
      return { missionIndex, under, at };
    })
    .find((f) => f.at >= 0);
  if (!found) return [];
  const { missionIndex, under, at } = found;
  const ops = Array.isArray(entry.ops) ? entry.ops : [];
  const by = (op: string) => ops.filter((o) => o?.op === op).flatMap((o) => names(o.cards));
  const killed = by('kill');
  const stopped = by('stop');
  const overCost = typeof entry.overcome === 'string';
  const rest = overCost && typeof entry.restUnder === 'number' ? under.slice(at + 1, at + 1 + entry.restUnder) : [];
  return [
    {
      ...overcomeEvent({ id: under[at].id, name }, missionIndex, overCost ? 'overCost' : 'faced'),
      ...(typeof entry.prevented === 'string' ? { prevented: entry.prevented } : {}),
      ...(killed.length ? { killed } : {}),
      ...(stopped.length ? { stopped } : {}),
    },
    ...rest.map((c) => overcomeEvent({ id: c.id, name: nameOf(c) }, missionIndex, 'overCost')),
  ];
}

/**
 * A solo game's overcome by hand (#2168): a move of a seen dilemma from the stack beneath the attempted mission while the
 * attempt faces dilemmas, the player's 4.a. A bot game overcomes by its Resolve, and the same move outside the facing is
 * a fix of the table.
 */
export function movedOvercomeEvents(table: TableState, move: RecordMove): GameEvent[] {
  const attempt = table.attempt;
  if (!attempt || attempt.phase !== 'face' || attempt.botSpend !== undefined) return [];
  if (move.from.kind !== 'dilemmaStack' || move.to.kind !== 'underMission' || move.to.mission !== missionName(table, attempt.missionIndex))
    return [];
  const seen = move.cards.filter((c): c is string => typeof c === 'string' && c !== '');
  return underMissionRun(table, attempt.missionIndex, seen).map((dilemma) => overcomeEvent(dilemma, attempt.missionIndex, 'faced'));
}

/**
 * Attempt done (#2168): the rest of the stack goes beneath the mission, each one overcome, not faced. "If all the
 * personnel you have attempting a mission are killed, stopped, or otherwise removed … the remaining dilemmas in your
 * opponent's dilemma stack are overcome" (Rulebook v4, 2. Execute Orders › Facing Dilemmas, p. 12). One action, with
 * one event per dilemma.
 */
export function endedOvercomeEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'attemptEnded' }>): GameEvent[] {
  const moved = names(entry.moved);
  const missionIndex = table.missions.findIndex((s) => s.mission && nameOf(s.mission) === entry.mission);
  if (!moved.length || missionIndex < 0) return [];
  return underMissionRun(table, missionIndex, moved).map((dilemma) => overcomeEvent(dilemma, missionIndex, 'noOneLeft'));
}

/**
 * A failed attempt (#2195), after the dilemmas Attempt done put beneath the mission: one `attemptFailed`, then a
 * `stopped` of the personnel the fail stopped, not by a dilemma. "If he or she cannot, all of the personnel involved are
 * stopped and all "When . . . fail a mission attempt" triggers and "When . . . mission attempt fails" triggers process."
 * (Rulebook v4, Glossary › attempting missions, 5.c, p. 16). The fail is the event the 5.c rows wait for, and the stop
 * is the action that is part of it, so the fail comes first and a "When … stopped" row hears the stop after it. An
 * attempt with no one left fails with none involved and stops no one.
 */
export function failedEvents(table: TableState, entry: Extract<RecordEntry, { kind: 'attemptEnded' }>): GameEvent[] {
  if (entry.failed !== true) return [];
  const missionIndex = table.missions.findIndex((s) => s.mission && nameOf(s.mission) === entry.mission);
  if (missionIndex < 0) return [];
  const ids = names(entry.involvedIds);
  const involved = names(entry.involved).map((name, i) => (ids[i] ? { id: ids[i], name } : { name }));
  // The stopped are among the involved: each takes the id of the first involved card of its name not yet taken.
  const left = [...involved];
  const stopped = names(entry.stopped).map((name) => {
    const at = left.findIndex((c) => c.name === name);
    return at < 0 ? namedCard(table, name, onTable) : left.splice(at, 1)[0];
  });
  return [
    {
      kind: 'attemptFailed',
      missionIndex,
      involved,
      ...(typeof entry.began === 'number' ? { began: entry.began } : {}),
      ...(Array.isArray(entry.stoppedDuring) ? { stoppedDuring: names(entry.stoppedDuring) } : {}),
    },
    ...(stopped.length ? [{ kind: 'stopped' as const, cards: stopped, byDilemma: false }] : []),
  ];
}

// The personnel a prevent stopped in the prevented action's place (#2083, Escape): the card's stop, not the dilemma's.
export const insteadStopped = (prevented: { cards?: unknown; instead?: unknown } | undefined): string[] =>
  prevented?.instead === 'stop' ? names(prevented.cards) : [];

// The personnel a prevent killed in the prevented action's place (#2617, Twist of Fate): the card's kill, not the dilemma's.
export const insteadKilled = (prevented: { instead?: unknown; killedInstead?: unknown } | undefined): string[] =>
  prevented?.instead === 'killRandomPresent' ? names(prevented.killedInstead) : [];

// The personnel a prevent removed from the game in the prevented action's place (#2868, Future Enterprise Displaced
// Starship): the card's removal, not the dilemma's, each found in the discard pile, flagged.
export const insteadRemoved = (table: TableState, prevented: { cards?: unknown; instead?: unknown } | undefined): GameEvent[] => {
  const cards = prevented?.instead === 'remove' ? names(prevented.cards) : [];
  const removed = table.discard.filter((c) => c.removedFromGame);
  return cards.length ? [{ kind: 'removedFromGame', from: 'instead', cards: cards.map((n) => heldCard(removed, n)) }] : [];
};

export const stoppedByPlayer = (table: TableState, cards: string[]): GameEvent[] =>
  cards.length ? [{ kind: 'stopped', cards: namedCards(table, cards, onTable), byDilemma: false }] : [];

// The events of the entry itself, before those of a change of segment.
function entryEvents(entry: RecordEntry, table: TableState): GameEvent[] {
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
          ...shipMovedEvents(table, m, entrySegment(entry)),
          ...movedOvercomeEvents(table, m),
          // A "when you play" effect's exchange (#2303), examine or reveal (#2307).
          ...(Array.isArray(m?.cards) ? moveEffects(m) : []).flatMap((e) => effectRecordEventsOf(table, e, fromDeck)),
        ]),
        // A resolve's step that is one entry with the play after it (#2303).
        ...effectRecordEventsOf(table, entry.effectOf?.effect, fromDeck),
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
        ...effectRecordEventsOf(table, entry.effect),
        ...(entry.played ? interruptPlayedEvents(table, entry.id, entry.card) : []),
        ...costTopDiscards(table, entry.cost),
        ...costHandDiscards(table, entry.cost, entry.card),
      ];
    case 'playEffect':
    case 'orderEffect':
    case 'triggerEffect':
    case 'stateEffect':
      return effectRecordEventsOf(table, entry.effect);
    case 'effectStep':
      // A resolve's stage after its first (#2354): Miracle Working's place of the hand on the bottom of the draw deck.
      return effectRecordEventsOf(table, { steps: [entry.step] });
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
    case 'triggerUsed':
      return [
        ...costKills(table, entry.cost?.killedPersonnel),
        ...stoppedByPlayer(table, insteadStopped(entry.prevented)),
        ...costKills(table, insteadKilled(entry.prevented)),
        ...insteadRemoved(table, entry.prevented),
        // The exchange, then the overcome it transferred (#2303); an examine or a reveal (#2307).
        ...effectRecordEventsOf(table, entry.effect),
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

// The play of an interrupt by its use (#2596, #2520): an order's or a response's, which the entry records as `played`.
// "An interrupt is a card representing an important occurrence, which you destroy (place in your discard pile) after
// you play it." (Types of Cards › Interrupt, p. 5) It is the play's own event, so the rows that hear a play hear it, in
// the resolving zone, where the card is while its window stands. It goes after the entry's other events, so the records
// of an older save keep their addresses. An attempt ability's interrupt gives it too (#2675).
export function interruptPlayedEvents(table: TableState, id: string, name: string): GameEvent[] {
  const card = findInstanceAnywhere(table, id)?.instance.card;
  const traits = turnPlayOf(card);
  return [{ kind: 'played', card: { id, name }, type: traits.type || 'interrupt', traits, place: 'resolving' }];
}

// The kills of a bot dilemma's end-of-turn clause (#2191, Nanite Attack), by that dilemma, its offer's source.
export function placedDilemmaKills(table: TableState, entry: Extract<RecordEntry, { kind: 'triggerUsed' }>): GameEvent[] {
  const killed = names(entry.placedDilemma?.killed);
  if (!killed.length) return [];
  const dilemma = typeof entry.target?.source === 'string' ? { dilemma: { id: entry.target.source, name: String(entry.card ?? '') } } : {};
  return [{ kind: 'killed', cards: namedCards(table, killed, (f) => f.place === 'discard'), byDilemma: true, ...dilemma }];
}

/**
 * The game events of `entry`, an entry of the effective log, read with `table`, the table it left (or one later,
 * whose instances it still finds), and `previous`, the entry before it, for the segment the turn left. A `move`
 * gives a `played` for each card it charged and a `shipMoved` for each ship the Move a Ship order moved; a Draw 7 starts the first turn. A change of segment, by the next-turn
 * button or by an attempt started in play and draw, ends the segment before it and starts the new one; the next
 * turn ends the last segment, starts the turn and its play and draw; the start of the discard segment ends the
 * turn (`turnEnding`). An entry from before a field existed gives the events it can: a move with no `plays` its
 * plays with no traits, an entry with no `segment` play and draw. Each event has its `step` (`STEP_OF_EVENT`, #2005).
 */
export function gameEventsOf(entry: RecordEntry, table: TableState, previous?: RecordEntry): GameEvent[] {
  // Each event carries the step of the timing sequences it is (#2005).
  return untimedEventsOf(entry, table, previous).map((e) => ({ ...e, step: STEP_OF_EVENT[e.kind] }));
}

function untimedEventsOf(entry: RecordEntry, table: TableState, previous?: RecordEntry): GameEvent[] {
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
  events.push(...withAttemptInProgress(table, entryEvents(entry, table)));
  const after = entrySegment(entry);
  if (after !== before) events.push({ kind: 'segmentEnded', segment: before }, { kind: 'segmentStarted', segment: after });
  // The discard segment is the end of the turn (#1946): its "at the end of this turn" actions come before `nextTurn`.
  if (after === 'discard' && before !== 'discard') events.push({ kind: 'turnEnding', turn: entry.turn });
  return events;
}
