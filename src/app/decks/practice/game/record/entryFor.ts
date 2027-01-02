// The entry of the record that one player action makes (#1065, #2218): `recordEntryFor` reads the table
// before and after the action and captures the display names the text needs at that moment.
// `entries.ts` describes the record.

import { cardDisplayName } from '../../../../../lib/cardCount';
import {
  applyResolveChange,
  cardsAt,
  drawReshuffles,
  findInstanceAnywhere,
  MoveTarget,
  moveRangeCost,
  ResolveOp,
  resolvableSnapshot,
  stoppedPersonnelIdsOf,
  TableAction,
  TableState,
  TableZone,
  tableReducer,
  type Attempt,
} from '../../tableReducer';
import { shipRangeOnTable } from '../../shipRange';
import { attemptCompletionRefusedOf, completionEffectOf, involvedSpecies } from '../../completionEffects';
import { defaultCoverOf } from '../../attempt';
import { CostDestination } from '../../../../../lib/playCost';
import { firstTurnGrantsOf } from '../../../../../lib/costModels/registry';
import { costFactsOf, slotQuadrantOf, turnPlayOf } from '../../costFacts';
import type { CompletionRecord, RecordEntry, RecordMove, RecordPlace } from './entries';

// The draw and the spend an attempt started with (#1759), and the cards a draw instruction drew into the hand.
// `downloadId`: the card a download instruction took as the attempt began (#1828), which is no draw.
const attemptStartFields = (
  before: TableState,
  after: TableState,
  downloadId?: string,
  removedDilemmas?: readonly string[],
): { draw?: number; spend?: number; drewCards?: number; downloaded?: string; removed?: string[] } => {
  const downloaded = downloadId ? before.drawDeck.find((c) => c.id === downloadId) : undefined;
  const got = downloaded && after.hand.some((c) => c.id === downloadId) ? downloaded : undefined;
  const drewCards = after.hand.length - before.hand.length - (got ? 1 : 0);
  // The bot's dilemmas of the core it removed from the game as the attempt began (#3191), by name.
  const removed = (removedDilemmas ?? []).flatMap((id) => {
    const card = before.core.find((c) => c.id === id);
    return card && after.discard.some((c) => c.id === id && c.removedFromGame) ? [cardDisplayName(card.card)] : [];
  });
  return {
    ...(after.attempt ? { draw: after.attempt.draw, spend: after.attempt.spend } : {}),
    ...(drewCards > 0 ? { drewCards } : {}),
    ...(got ? { downloaded: cardDisplayName(got.card) } : {}),
    ...(removed.length ? { removed } : {}),
  };
};

// The player's personnel stopped during the attempt (#2671): stopped on `table` at its end and not as it began. None
// for an attempt saved before, which recorded no `stoppedAtStart`.
const stoppedDuringOf = (attempt: Attempt, table: TableState): { stoppedDuring?: string[] } => {
  if (!attempt.stoppedAtStart) return {};
  const before = new Set(attempt.stoppedAtStart);
  return { stoppedDuring: stoppedPersonnelIdsOf(table).filter((id) => !before.has(id)) };
};

export const missionName = (state: TableState, index: number): string => {
  const mission = state.missions[index]?.mission;
  return mission ? cardDisplayName(mission.card) : `Mission ${index + 1}`;
};

// Where a resolved dilemma went (#1599), for the log, from the target of its move.
function wentText(state: TableState, to: MoveTarget, position?: 'top' | 'bottom'): string {
  if (to === 'core') return 'goes to your core';
  if (to === 'dilemmaPile') return position === 'top' ? 'goes on top of the dilemma pile' : 'returns to the dilemma pile';
  if (typeof to === 'object' && to.zone === 'missionPile') {
    const mission = state.missions[to.missionIndex]?.mission;
    return `goes under ${mission ? cardDisplayName(mission.card) : 'the mission'}`;
  }
  if (typeof to === 'object' && to.zone === 'on') return `is placed on ${cardName(state, to.targetId)}`;
  return 'leaves the stack';
}

export const cardName = (state: TableState, id: string): string => {
  const found = findInstanceAnywhere(state, id);
  return found ? cardDisplayName(found.instance.card) : 'a card';
};

/**
 * The names of the cards placed on each card of `ids` (#2959), which the move sends to the discard pile with it, the crew
 * of a placed ship too, in the order of `ids`; none when no card had any. Medical Teams' "When this event is destroyed,
 * you may place each personnel here at your headquarters mission" reads them from the `destroyed` event.
 */
export const placedOnNames = (table: TableState, ids: string[]): { placedOn?: string[][] } => {
  const on = ids.map((id) =>
    (findInstanceAnywhere(table, id)?.instance.placedOn ?? []).flatMap((c) => [c, ...(c.crew ?? [])]).map((c) => cardName(table, c.id)),
  );
  return on.some((names) => names.length) ? { placedOn: on } : {};
};

// The place of a card or a move target, read from the table before the action.
export function recordPlace(state: TableState, zone: TableZone): RecordPlace {
  if (zone === 'missions') return { kind: 'missions' };
  if (typeof zone === 'string') return { kind: zone };
  switch (zone.zone) {
    case 'shipRow':
      return { kind: 'shipRow', mission: missionName(state, zone.missionIndex) };
    case 'crew':
      return { kind: 'crew', ship: cardName(state, zone.shipId) };
    case 'missionPile':
      return { kind: zone.pile, mission: missionName(state, zone.missionIndex) };
    case 'on':
      return { kind: 'on', card: cardName(state, zone.targetId) };
  }
}

// A key per place, to tell a drop back in the card's own place, and to group moves.
export const tableZoneKey = (zone: TableZone): string => {
  if (typeof zone === 'string') return zone;
  switch (zone.zone) {
    case 'shipRow':
      return `shipRow-${zone.missionIndex}`;
    case 'crew':
      return `crew-${zone.shipId}`;
    case 'missionPile':
      return `missionPile-${zone.missionIndex}-${zone.pile}`;
    case 'on':
      return `on-${zone.targetId}`;
  }
};

const placeKey = (place: RecordPlace): string => JSON.stringify(place);

const ORDERED_PLACES: ReadonlySet<MoveTarget> = new Set<MoveTarget>(['drawDeck', 'dilemmaPile']);

// The moves of one player action, with every move that changed nothing left out: a refused move,
// and a drop back in the card's own place (which only reorders an unordered zone).
// `removed` names the cards the same action removed from the game (#1730), each in a group of its own.
export function moveEntry(
  before: TableState,
  moves: Extract<TableAction, { type: 'move' }>[],
  unseen: boolean,
  removed: ReadonlySet<string> = new Set(),
): RecordMove[] {
  const groups: RecordMove[] = [];
  let state = before;
  for (const move of moves) {
    const found = findInstanceAnywhere(state, move.id);
    const next = tableReducer(state, move);
    if (found && next !== state && tableZoneKey(found.zone) !== tableZoneKey(move.to)) {
      const from = recordPlace(state, found.zone);
      const to = recordPlace(state, move.to);
      const position = ORDERED_PLACES.has(move.to) ? (move.position ?? 'bottom') : undefined;
      const card = unseen ? null : cardDisplayName(found.instance.card);
      const used = moveRangeCost(state, found.zone, move.to, found.instance);
      // The Range is the ship's on the table after the move (#1635), as its card shows it.
      const range =
        used === undefined ? undefined : { used, left: shipRangeOnTable(next, found.instance) - (next.rangeUsed?.[move.id] ?? 0) };
      const cost = typeof move.cost === 'number' ? move.cost : null;
      const source = cost !== null && move.costSource ? move.costSource : null;
      const landed = cost !== null ? findInstanceAnywhere(next, move.id) : null;
      const play =
        cost !== null
          ? turnPlayOf(found.instance.card, landed ? slotQuadrantOf(next, costDestination(next, landed.zone).missionIndex) : undefined)
          : null;
      const uses = cost !== null && move.costUses?.length ? move.costUses : null;
      const removedFromGame = removed.has(move.id);
      const warnings = move.ruleWarnings?.length ? move.ruleWarnings : null;
      const group = groups.find(
        (g) =>
          placeKey(g.from) === placeKey(from) &&
          placeKey(g.to) === placeKey(to) &&
          g.position === position &&
          !!g.removedFromGame === removedFromGame,
      );
      if (group) {
        if (cost !== null || group.costs) group.costs = [...(group.costs ?? group.cards.map(() => null)), cost];
        if (source || group.sources) group.sources = [...(group.sources ?? group.cards.map(() => null)), source];
        if (play || group.plays) group.plays = [...(group.plays ?? group.cards.map(() => null)), play];
        if (uses || group.uses) group.uses = [...(group.uses ?? group.cards.map(() => null)), uses];
        group.cards.push(card);
        if (range) group.range = [...(group.range ?? []), range];
        if (warnings) group.warnings = [...(group.warnings ?? []), ...warnings];
      } else
        groups.push({
          cards: [card],
          from,
          to,
          ...(position ? { position } : {}),
          ...(range ? { range: [range] } : {}),
          ...(cost !== null ? { costs: [cost] } : {}),
          ...(source ? { sources: [source] } : {}),
          ...(play ? { plays: [play] } : {}),
          ...(uses ? { uses: [uses] } : {}),
          ...(removedFromGame ? { removedFromGame: true as const } : {}),
          ...(warnings ? { warnings: [...warnings] } : {}),
        });
    }
    state = next;
  }
  // A 'top' drop dispatches its group in reverse (#677), so the cards read in the group's order.
  return groups.map((g) =>
    g.position === 'top'
      ? {
          ...g,
          cards: [...g.cards].reverse(),
          ...(g.costs ? { costs: [...g.costs].reverse() } : {}),
          ...(g.sources ? { sources: [...g.sources].reverse() } : {}),
          ...(g.plays ? { plays: [...g.plays].reverse() } : {}),
          ...(g.uses ? { uses: [...g.uses].reverse() } : {}),
        }
      : g,
  );
}

function flipEntry(before: TableState, flips: Extract<TableAction, { type: 'flip' }>[]) {
  const cards: { name: string; face: 'up' | 'down' }[] = [];
  let state = before;
  for (const flip of flips) {
    const next = tableReducer(state, flip);
    const found = next !== state ? findInstanceAnywhere(next, flip.id) : null;
    if (found) cards.push({ name: cardDisplayName(found.instance.card), face: found.instance.face });
    state = next;
  }
  return cards;
}

type EntryBody = RecordEntry extends infer E ? (E extends RecordEntry ? Omit<E, 'turn' | 'segment'> : never) : never;

function singleEntry(before: TableState, action: TableAction, after: TableState): EntryBody | null {
  switch (action.type) {
    case 'drawCard':
      if (after === before) return null;
      return {
        kind: 'draw',
        from: action.from as 'drawDeck' | 'dilemmaPile',
        to: action.to as 'hand' | 'dilemmaHand',
        ...(drawReshuffles(before, action) ? { shuffled: true as const } : {}),
        ...(typeof action.cost === 'number' ? { cost: action.cost } : {}),
        ...(action.held ? { held: true as const } : {}),
        ...(action.ruleWarnings?.length ? { warnings: [...action.ruleWarnings] } : {}),
      };
    case 'move': {
      const moves = moveEntry(before, [action], false);
      return moves.length ? { kind: 'move', moves } : null;
    }
    case 'selectAgain':
    case 'replacePick': {
      if (after === before) return null;
      const dilemma = cardName(before, before.attempt!.revealSnapshot!.dilemmaId);
      const card = cardName(before, action.type === 'selectAgain' ? action.eventId : action.cardId);
      return action.type === 'selectAgain'
        ? { kind: 'selectedAgain', card, dilemma }
        : { kind: 'pickReplaced', card, dilemma, from: cardName(before, action.from), to: cardName(before, action.to) };
    }
    case 'destroyRevealEvents':
      if (after === before) return null;
      return {
        kind: 'revealEventsDestroyed',
        dilemma: cardName(before, before.attempt!.revealSnapshot!.dilemmaId),
        cards: action.ids.map((id) => cardName(before, id)),
        ...placedOnNames(before, action.ids),
      };
    case 'flip': {
      const cards = flipEntry(before, [action]);
      const hooks = (after.attempt?.revealSnapshot?.dilemmaId === action.id ? after.attempt.revealSnapshot.hooks : undefined) ?? [];
      return cards.length
        ? {
            kind: 'flip',
            cards,
            ...(hooks.length ? { hooks: hooks.map((h) => ({ by: h.by, cards: h.ids.map((id) => cardName(before, id)) })) } : {}),
          }
        : null;
    }
    case 'flipMission': {
      if (after === before) return null;
      const index = after.missions.findIndex((slot) => slot.mission?.id === action.id);
      return { kind: 'flipMission', mission: missionName(before, index), flipped: !!after.missions[index].mission!.flipped };
    }
    case 'shuffle':
      if (cardsAt(before, action.location).length < 2) return null;
      return { kind: 'shuffle', place: recordPlace(before, action.location) };
    case 'reorder':
      return after === before ? null : { kind: 'reorder', zone: action.zone };
    case 'setStopped': {
      const cards = action.ids
        .map((id) => findInstanceAnywhere(before, id))
        .filter((found) => found && !!found.instance.stopped !== action.stopped)
        .map((found) => cardDisplayName(found!.instance.card));
      return cards.length ? { kind: 'stopped', cards, stopped: action.stopped } : null;
    }
    case 'setRemovedFromGame': {
      const cards = action.ids
        .map((id) => findInstanceAnywhere(before, id))
        .filter((found) => found && !!found.instance.removedFromGame !== action.removedFromGame)
        .map((found) => cardDisplayName(found!.instance.card));
      return cards.length ? { kind: 'removedFromGame', cards, removedFromGame: action.removedFromGame } : null;
    }
    case 'setMissionCompleted': {
      const slot = before.missions[action.missionIndex];
      if (!slot?.mission || !!slot.completed === action.completed) return null;
      // The cover of a completion (#2262): the player's, or the default one.
      const cover = action.completed
        ? action.usedSkills
          ? { usedSkills: action.usedSkills, branch: action.branch }
          : defaultCoverOf(before, action.missionIndex)
        : undefined;
      const entry = {
        kind: 'missionCompleted' as const,
        mission: missionName(before, action.missionIndex),
        completed: action.completed,
        ...(cover?.usedSkills.length ? { usedSkills: cover.usedSkills.map((u) => ({ id: u.id, skills: [...u.skills] })) } : {}),
        ...(cover?.usedSkills.length && cover.branch !== undefined ? { branch: cover.branch } : {}),
        ...(action.completed && before.attempt?.missionIndex === action.missionIndex && before.attempt.began !== undefined
          ? { began: before.attempt.began }
          : {}),
        ...(action.completed && before.attempt?.missionIndex === action.missionIndex ? stoppedDuringOf(before.attempt, before) : {}),
      };
      // A completion whose effect checks the species involved (#1828, Cheron) records the count, Skip too.
      const scoring = action.completed ? completionEffectOf(before, action.missionIndex) : undefined;
      return scoring?.kind === 'score' && scoring.condition?.kind === 'species'
        ? { ...entry, effect: { species: involvedSpecies(before, action.missionIndex).length } }
        : entry;
    }
    case 'startAttempt':
      if (after === before) return null;
      return {
        kind: 'attemptStarted',
        mission: missionName(before, action.missionIndex),
        ...(action.shipId ? { ship: cardName(before, action.shipId) } : {}),
        personnel: action.personnel,
        subtract: action.subtract,
        ...attemptStartFields(before, after, action.downloadId, action.removedDilemmas),
        ...(action.changes?.length ? { changes: [...action.changes] } : {}),
        ...(action.ruleWarnings?.length ? { warnings: [...action.ruleWarnings] } : {}),
        ...(action.botSpend !== undefined && action.botSplit ? { bot: true as const } : {}),
      };
    case 'botDrawDilemmas': {
      if (after === before || !before.attempt) return null;
      const stacked = new Set(after.dilemmaStack.map((c) => c.id));
      const unchosen = action.drawn.filter((id) => !stacked.has(id));
      const returned = unchosen.length;
      return {
        kind: 'botDrew',
        mission: missionName(before, before.attempt.missionIndex),
        draw: before.attempt.draw,
        spend: before.attempt.spend,
        drew: action.drawn.length,
        stacked: stacked.size,
        ...(action.random ? { random: true as const } : {}),
        ...(returned ? { returned, unchosen } : {}),
        ...(action.redrawn ? { redrew: action.redrawn.length } : {}),
        ...(action.chosenBy ? { chose: action.chosenBy } : {}),
      };
    }
    case 'endAttempt':
      if (after === before || !before.attempt) return null;
      // The dilemmas go under the mission face up, so the log names each one, a face-down one too.
      const moved = before.dilemmaStack.map((c) => cardDisplayName(c.card));
      const failed = !before.missions[before.attempt.missionIndex]?.completed;
      const refused = failed ? attemptCompletionRefusedOf(before, before.attempt.missionIndex) : undefined;
      const involved = failed
        ? (after.missions[before.attempt.missionIndex]?.involved ?? []).flatMap((id) => {
            const found = findInstanceAnywhere(after, id);
            return found ? [{ id, name: cardDisplayName(found.instance.card) }] : [];
          })
        : [];
      return {
        kind: 'attemptEnded',
        mission: missionName(before, before.attempt.missionIndex),
        ...(moved.length ? { moved } : {}),
        ...(failed
          ? {
              failed: true as const,
              involved: involved.map((c) => c.name),
              involvedIds: involved.map((c) => c.id),
              // Less those a prevent of the pending stop took out (#2196).
              stopped: involved.filter((c) => !before.attempt!.failing?.notStopped?.includes(c.id)).map((c) => c.name),
              ...(after.segment === 'discard' && before.segment !== 'discard' ? { discardSegment: true as const } : {}),
              ...(before.attempt.began !== undefined ? { began: before.attempt.began } : {}),
              ...stoppedDuringOf(before.attempt, after),
              // The clause that forbade the completion (#2825), the reason of the fail.
              ...(refused ? { refused } : {}),
            }
          : {}),
      };
    case 'failAttempt':
      return after === before || !before.attempt
        ? null
        : { kind: 'attemptFailing', mission: missionName(before, before.attempt.missionIndex) };
    case 'setAttemptPhase': {
      if (after === before || !before.attempt) return null;
      const unchosen = action.phase === 'face' ? before.dilemmaHand : [];
      const returned = unchosen.map((c) => cardDisplayName(c.card));
      return {
        kind: 'attemptPhase',
        mission: missionName(before, before.attempt.missionIndex),
        phase: action.phase,
        ...(returned.length ? { returned, unchosen: unchosen.map((c) => c.id) } : {}),
      };
    }
    case 'botAttempt': {
      if (after === before) return null;
      const stacked = new Set(after.dilemmaStack.map((c) => c.id));
      const unchosen = action.drawn.filter((id) => !stacked.has(id));
      const returned = unchosen.length;
      return {
        kind: 'botAttempt',
        mission: missionName(before, action.missionIndex),
        ...(action.shipId ? { ship: cardName(before, action.shipId) } : {}),
        personnel: action.personnel,
        subtract: action.subtract,
        ...attemptStartFields(before, after, action.downloadId, action.removedDilemmas),
        ...(action.changes?.length ? { changes: [...action.changes] } : {}),
        drew: action.drawn.length,
        stacked: stacked.size,
        ...(action.random ? { random: true as const } : {}),
        ...(returned ? { returned, unchosen } : {}),
        ...(action.redrawn ? { redrew: action.redrawn.length } : {}),
        ...(action.chosenBy ? { chose: action.chosenBy } : {}),
        ...(action.ruleWarnings?.length ? { warnings: [...action.ruleWarnings] } : {}),
      };
    }
    case 'resolveDilemma': {
      if (after === before || !resolvableSnapshot(before, action.dilemmaId)) return null;
      // Only the cards the table changed: a card that left the row first is skipped, and named nowhere.
      const ops: { op: ResolveOp; cards: string[] }[] = [];
      let state = before;
      for (const { op, ids, ship } of action.changes) {
        const cards: string[] = [];
        for (const id of ids) {
          const next = applyResolveChange(state, op, id, ship);
          if (next !== state) cards.push(cardName(state, id));
          state = next;
        }
        if (cards.length) ops.push({ op, cards });
      }
      const steps = action.steps;
      const names = (ids: string[]) => ids.map((id) => cardName(before, id));
      // As the preview, a select of personnel already selected adds no step.
      const seen = new Set<string>();
      const selects = (steps?.selects ?? []).filter((ids) => {
        const fresh = !ids.length || ids.some((id) => !seen.has(id));
        ids.forEach((id) => seen.add(id));
        return fresh;
      });
      // A dispatch that leaves the dilemma unresolved (#2069) records its progress, and none of the end fields: the
      // reducer applies the overcome, the modifiers and the move only with the last action.
      const snapshot = after.attempt?.revealSnapshot;
      const done = !!snapshot?.resolved;
      return {
        kind: 'dilemmaResolved',
        dilemma: action.dilemma,
        dilemmaId: action.dilemmaId,
        ...(!done ? { progress: { applied: snapshot?.applied?.length ?? 0, total: action.total ?? 0 } } : {}),
        ...(action.chosen?.length ? { chosen: names(action.chosen) } : {}),
        ...(() => {
          const consumed = (action.consumed ?? []).filter((id) => !after.dilemmaPile.some((c) => c.id === id)).length;
          return consumed ? { consumed } : {};
        })(),
        ...(selects.length ? { selected: selects.map(names) } : {}),
        ...(steps?.checks.length
          ? {
              checks: steps.checks.map((c) => ({
                text: c.text,
                met: names(c.met),
                ...(c.subject ? { subject: c.subject } : {}),
                ...(c.subject && c.met.length && c.met.length === c.ids.length ? { all: true as const } : {}),
              })),
            }
          : {}),
        ops,
        ...(action.notes?.length ? { notes: action.notes } : {}),
        // The modifiers ride on the dilemma's first dispatch (#2070), which may leave it unresolved.
        ...(action.modifiersClause ? { modifiers: action.modifiersClause } : {}),
        ...(() => {
          if (!done) return {};
          const went =
            action.move && !after.dilemmaStack.some((c) => c.id === action.dilemmaId)
              ? wentText(before, action.move.to, action.move.position)
              : null;
          const added = action.fetchedId && after.dilemmaStack[0]?.id === action.fetchedId ? cardName(after, action.fetchedId) : null;
          const restReturned = (action.restToPile ?? []).filter((id) => after.dilemmaPile.some((c) => c.id === id)).length;
          const restUnder = action.overcome
            ? (action.restUnder ?? []).filter((id) => !after.dilemmaStack.some((c) => c.id === id)).length
            : 0;
          return {
            ...(went ? { went } : {}),
            ...(added ? { added } : {}),
            ...(restReturned ? { restReturned } : {}),
            ...(action.overcome ? { overcome: action.overcome } : {}),
            ...(restUnder ? { restUnder } : {}),
            ...(action.prevented ? { prevented: action.prevented } : {}),
            ...(action.returned ? { returned: action.returned } : {}),
            ...(went && action.ruleWarnings?.length ? { warnings: [...action.ruleWarnings] } : {}),
          };
        })(),
      };
    }
    // The turn waits while an event resolves (#1727): a held button makes no entry.
    case 'nextTurn':
      return after === before ? null : { kind: 'nextTurn' };
    case 'drawOpeningHand': {
      if (after === before) return null;
      const grants = firstTurnGrantsOf(costFactsOf(before, []));
      return { kind: 'openingHand', count: after.hand.length - before.hand.length, ...(grants.length ? { grants } : {}) };
    }
    case 'advanceSegment':
      if (after === before) return null;
      return after.turn !== before.turn ? { kind: 'nextTurn' } : { kind: 'segment', to: after.segment };
    case 'adjustScore':
      if (after.score === before.score) return null;
      return { kind: 'score', delta: after.score - before.score, score: after.score };
    default:
      return null;
  }
}

// A batch that completes a mission and then applies its effect (#1757): its first action marks a mission
// complete, and more follow. Null for every other batch.
export const completionOf = (actions: TableAction[]): Extract<TableAction, { type: 'setMissionCompleted' }> | null => {
  const first = actions[0];
  return actions.length > 1 && first?.type === 'setMissionCompleted' && first.completed ? first : null;
};

// The entry of a completion and its effect (#1757): the `missionCompleted` entry, with what the effect did
// once the completion applied. An effect that changed nothing leaves the plain entry.
function completionEntry(
  before: TableState,
  completion: Extract<TableAction, { type: 'setMissionCompleted' }>,
  rest: TableAction[],
  after: TableState,
): EntryBody | null {
  const done = tableReducer(before, completion);
  const plain = singleEntry(before, completion, done);
  if (!plain || plain.kind !== 'missionCompleted') return plain;
  const moves = rest.filter((a): a is Extract<TableAction, { type: 'move' }> => a.type === 'move');
  const logMoves = moves.length ? moveEntry(done, moves, false) : [];
  const afterMoves = moves.reduce(tableReducer, done);
  const shuffle = rest.find((a): a is Extract<TableAction, { type: 'shuffle' }> => a.type === 'shuffle');
  const shuffled = shuffle && cardsAt(afterMoves, shuffle.location).length >= 2 ? recordPlace(afterMoves, shuffle.location) : undefined;
  const flip = rest.find((a): a is Extract<TableAction, { type: 'flipMission' }> => a.type === 'flipMission');
  const flipped = flip ? !!after.missions[completion.missionIndex]?.mission?.flipped : false;
  const scored = after.score - done.score;
  const killed =
    completionEffectOf(before, completion.missionIndex)?.kind === 'kill'
      ? logMoves.flatMap((m) => m.cards).filter((c): c is string => typeof c === 'string')
      : [];
  const effect: CompletionRecord = {
    ...plain.effect,
    ...(logMoves.length ? { moves: logMoves } : {}),
    ...(shuffled ? { shuffled } : {}),
    ...(flipped ? { flipped: true as const } : {}),
    ...(scored > 0 ? { scored } : {}),
    ...(killed.length ? { killed } : {}),
  };
  return Object.keys(effect).length ? { ...plain, effect } : plain;
}

// Several table actions that are one player action (#1065): a group drag, a selection's Discard,
// Flip or Download. They apply through `tableReducer` in order, the same as one dispatch each, and
// make one entry. `unseen` says the player did not see the cards' faces: a drag that showed the
// card back (#814).
export type BatchAction = { type: 'batch'; actions: TableAction[]; unseen?: boolean };

// The entry one player action makes, or null when it changed nothing the log records. `after` is
// the table once every action of the batch applied. The entry belongs to the turn after the
// action, so the entry of `nextTurn` heads the group of the new turn.
export function recordEntryFor(before: TableState, action: TableAction | BatchAction, after: TableState): RecordEntry | null {
  let body: EntryBody | null;
  const completion = action.type === 'batch' ? completionOf(action.actions) : null;
  if (completion) {
    body = completionEntry(before, completion, action.type === 'batch' ? action.actions.slice(1) : [], after);
  } else if (action.type === 'batch') {
    const moves = action.actions.filter((a): a is Extract<TableAction, { type: 'move' }> => a.type === 'move');
    const flips = action.actions.filter((a): a is Extract<TableAction, { type: 'flip' }> => a.type === 'flip');
    if (moves.length) {
      // A `setRemovedFromGame` after the moves marks the cards it removes on their move (#1730).
      const removed = new Set(action.actions.flatMap((a) => (a.type === 'setRemovedFromGame' && a.removedFromGame ? a.ids : [])));
      const logMoves = moveEntry(before, moves, !!action.unseen, removed);
      // The shuffle of a download runs after its moves, so it shuffles what the moves left.
      const afterMoves = moves.reduce(tableReducer, before);
      const shuffle = action.actions.find((a): a is Extract<TableAction, { type: 'shuffle' }> => a.type === 'shuffle');
      const shuffled = shuffle && cardsAt(afterMoves, shuffle.location).length >= 2 ? recordPlace(afterMoves, shuffle.location) : undefined;
      body = logMoves.length || shuffled ? { kind: 'move', moves: logMoves, ...(shuffled ? { shuffled } : {}) } : null;
    } else if (flips.length) {
      const cards = flipEntry(before, flips);
      body = cards.length ? { kind: 'flip', cards } : null;
    } else if (action.actions.length === 1) {
      body = singleEntry(before, action.actions[0], after);
    } else {
      body = null;
    }
  } else {
    body = singleEntry(before, action, after);
  }
  return body ? ({ ...body, turn: after.turn, segment: after.segment } as RecordEntry) : null;
}

// Where a card landed, for the cost models (#1702): the mission slot of a ship row or an away team, and
// for a crew the slot of the ship's row and the ship. A card placed on a mission card gives that slot as
// `onMissionIndex` (#1752). The core and a card placed on another card give neither.
export const costDestination = (table: TableState, zone: TableZone): CostDestination => {
  if (typeof zone === 'string') return {};
  if (zone.zone === 'on') {
    const onMissionIndex = table.missions.findIndex((slot) => slot.mission?.id === zone.targetId);
    return onMissionIndex >= 0 ? { onMissionIndex } : {};
  }
  if (zone.zone === 'shipRow' || zone.zone === 'missionPile') return { missionIndex: zone.missionIndex };
  if (zone.zone === 'crew') {
    const missionIndex = table.missions.findIndex((slot) => slot.ships.some((ship) => ship.id === zone.shipId));
    return missionIndex >= 0 ? { missionIndex, shipId: zone.shipId } : { shipId: zone.shipId };
  }
  return {};
};
