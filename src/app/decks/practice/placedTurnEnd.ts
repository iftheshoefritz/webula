// The bot's dilemmas placed on the player's table at the end of the player's turn (#2191): "At the end of each of your
// turns, …" of a dilemma on a ship or a mission card, its pile model's `turn.end` hook (`PlacedTurnEndHook`). The
// practice table offers each copy as a rule's offer of the turn's end (`placedBotDilemma`, `triggers.ts`); its use runs
// the hook here, with the roll the page made (`picks`), and applies what it did. It names no card.

import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf } from '../../../lib/cardTitle';
import { modelOf } from '../../../lib/dilemmaBot/pile/registry';
import type { PlacedTurnEnd, PlacedTurnEndCard, PlacedTurnEndHook, PlacedTurnEndOn } from '../../../lib/dilemmaBot/pile/model';
import { isHeadquarters } from '../../../lib/playPlaces/words';
import { playPlacesOf } from './playPlaces';
import { findInstanceAnywhere, tableReducer, type CardInstance, type TableState } from './tableReducer';

/** A bot dilemma placed on the player's table with a `turn.end` hook: the dilemma, its slot and the card it lies on. */
export interface PlacedTurnEndDilemma {
  instance: CardInstance;
  slot: number;
  on: CardInstance;
  hook: PlacedTurnEndHook;
}

/** What a `turn.end` hook did, in call order, by instance id. */
export type PlacedTurnEndOp = { op: 'select'; ids: string[] } | { op: 'kill'; ids: string[] } | { op: 'reveal'; ids: string[] } | { op: 'removeFromGame' };

const isDilemma = (c: CardInstance): boolean => String(c.card?.type ?? '').toLowerCase() === 'dilemma';
const nameOf = (c: CardInstance): string => (c.card ? cardDisplayName(c.card) : c.id);
const hookOf = (c: CardInstance): PlacedTurnEndHook | undefined => (c.card ? modelOf(cardDisplayName(c.card))?.placed?.['turn.end'] : undefined);

/**
 * The dilemmas of a bot game placed on a mission card or a ship of the player's whose pile model has a `turn.end` hook,
 * in mission order, the mission card's before its ships'. Every dilemma on the table of a bot game is the bot's. None in
 * a game of one player.
 */
export function placedTurnEndDilemmasOf(table: TableState): PlacedTurnEndDilemma[] {
  if (table.opponent !== 'bot') return [];
  return table.missions.flatMap((slot, i) =>
    [...(slot.mission ? [slot.mission] : []), ...slot.ships].flatMap((on) =>
      (on.placedOn ?? []).flatMap((instance) => {
        const hook = isDilemma(instance) ? hookOf(instance) : undefined;
        return hook ? [{ instance, slot: i, on, hook }] : [];
      })
    )
  );
}

// The card the dilemma lies on, as the hook reads it.
function onOf(table: TableState, placed: PlacedTurnEndDilemma): PlacedTurnEndOn {
  const card = (c: CardInstance): PlacedTurnEndCard => ({ id: c.id, name: nameOf(c) });
  if (placed.on !== table.missions[placed.slot].mission) {
    return { kind: 'ship', name: nameOf(placed.on), aboard: (placed.on.crew ?? []).filter((c) => c.card?.type === 'personnel').map(card) };
  }
  const slot = table.missions[placed.slot];
  return {
    kind: 'mission',
    name: nameOf(placed.on),
    headquarters: isHeadquarters(placed.on.card ?? null),
    staffedShip: slot.ships.some((ship) => (ship.crew ?? []).some((c) => c.card?.type === 'personnel')),
  };
}

/**
 * The hook of `placed` run on `table` (#2191): what it does, in call order. Each `select` takes the next of `picks`
 * when given, filtered to its pool, or rolls with `rand`, or, with neither, takes the first of its pool: the dry run
 * that decides whether the table offers it.
 */
export function placedTurnEndOpsOf(table: TableState, placed: PlacedTurnEndDilemma, picks?: string[][], rand?: () => number): PlacedTurnEndOp[] {
  const ops: PlacedTurnEndOp[] = [];
  const on = onOf(table, placed);
  const playable = (c: CardInstance): boolean => {
    const places = c.card ? playPlacesOf(c.card, table) : null;
    return !!places && (places.awayTeams.has(placed.slot) || table.missions[placed.slot].ships.some((ship) => places.crews.has(ship.id)));
  };
  let selects = 0;
  const context: PlacedTurnEnd = {
    on,
    hand: table.hand
      .filter((c) => c.card?.type === 'personnel')
      .map((c) => ({
        id: c.id,
        name: nameOf(c),
        title: cardTitleOf(nameOf(c)).toLowerCase(),
        nonAligned: /non-aligned/i.test(String(c.card?.affiliation ?? '')),
        playableHere: playable(c),
      })),
    select: (count, pool) => {
      const given = picks?.[selects++];
      let ids: string[];
      if (given) ids = given.filter((id) => pool.some((c) => c.id === id)).slice(0, count);
      else if (rand) {
        const left = pool.slice();
        ids = [];
        while (ids.length < count && left.length) ids.push(left.splice(Math.floor(rand() * left.length), 1)[0].id);
      } else ids = pool.slice(0, count).map((c) => c.id);
      ops.push({ op: 'select', ids });
      return pool.filter((c) => ids.includes(c.id));
    },
    kill: (cards) => {
      if (cards.length) ops.push({ op: 'kill', ids: cards.map((c) => c.id) });
    },
    reveal: (cards) => {
      if (cards.length) ops.push({ op: 'reveal', ids: cards.map((c) => c.id) });
    },
    removeFromGame: () => {
      ops.push({ op: 'removeFromGame' });
    },
  };
  placed.hook.act(context);
  return ops;
}

/** Whether the hook of `placed` would do anything: a selection alone does nothing. */
export const placedTurnEndActs = (table: TableState, placed: PlacedTurnEndDilemma): boolean =>
  placedTurnEndOpsOf(table, placed).some((o) => o.op !== 'select');

/** The rolled selections of the hook of the placed dilemma `id`, for the use's `picks`; null for no such dilemma. */
export function placedTurnEndPicksOf(table: TableState, id: string, rand: () => number): string[][] | null {
  const placed = placedTurnEndDilemmasOf(table).find((p) => p.instance.id === id);
  if (!placed) return null;
  return placedTurnEndOpsOf(table, placed, undefined, rand).flatMap((o) => (o.op === 'select' ? [o.ids] : []));
}

/** What the use of a placed dilemma's offer did, by name, for the log. */
export interface PlacedTurnEndRecord {
  killed?: string[];
  revealed?: string[];
  removed?: true;
}

/**
 * The use of the offer of the placed dilemma `id` (#2191): its hook run with `picks`, the kills to the discard pile, the
 * dilemma removed from the game, the reveals named only. Null when the dilemma is not placed on the table any more.
 */
export function applyPlacedTurnEnd(table: TableState, id: string, picks: string[][] = []): { table: TableState; record: PlacedTurnEndRecord } | null {
  const placed = placedTurnEndDilemmasOf(table).find((p) => p.instance.id === id);
  if (!placed) return null;
  const name = (cardId: string): string => {
    const found = findInstanceAnywhere(table, cardId)?.instance;
    return found ? nameOf(found) : cardId;
  };
  let next = table;
  const record: PlacedTurnEndRecord = {};
  for (const o of placedTurnEndOpsOf(table, placed, picks)) {
    if (o.op === 'kill') {
      next = o.ids.reduce<TableState>((t, cardId) => tableReducer(t, { type: 'move', id: cardId, to: 'discard' }), next);
      record.killed = [...(record.killed ?? []), ...o.ids.map(name)];
    } else if (o.op === 'reveal') {
      record.revealed = [...(record.revealed ?? []), ...o.ids.map(name)];
    } else if (o.op === 'removeFromGame') {
      next = removeFromGame(next, id);
      record.removed = true;
    }
  }
  return { table: next, record };
}

// "Remove from the game" (Glossary, p. 19): to the discard pile, flagged, as the `'remove'` op of a Resolve does.
const removeFromGame = (table: TableState, id: string): TableState =>
  tableReducer(tableReducer(table, { type: 'move', id, to: 'discard' }), { type: 'setRemovedFromGame', ids: [id], removedFromGame: true });
