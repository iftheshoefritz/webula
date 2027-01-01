// The practice table's side of the play-place model (#1855): the `PlaceTable` of a `TableState`, and
// where a card may be played on it (`playPlacesOfRow` in `src/lib/playPlaces/`).

import {
  playedBecomesOf,
  playPlacesOfRow,
  usesHostOfTurn,
  type PlaceCardRow,
  type PlaceTable,
  type PlayPlaces,
} from '../../../lib/playPlaces';
import { inPlayRowOf } from './keptAffiliation';
import type { CardInstance, TableState, TableZone } from './tableReducer';

export type { PlayPlaces } from '../../../lib/playPlaces';

/** The table as the play-place model reads it. The brig is the opponent's, so it commands nothing. */
export function placeTableOf(table: TableState): PlaceTable {
  // Each card in play with its kept affiliation (#2025), and whether it is stopped (#3075).
  const rows = (cards: CardInstance[]): PlaceCardRow[] =>
    cards.flatMap((c) => (c.card ? [c.stopped ? { ...inPlayRowOf(c), stopped: true } : inPlayRowOf(c)] : []));
  return {
    slots: table.missions.map((slot) => ({
      mission: slot.mission?.card ?? null,
      completed: !!slot.completed,
      awayTeam: rows(slot.awayTeam),
      ...(slot.mission?.placedOn?.length ? { placedOn: rows(slot.mission.placedOn) } : {}),
      ships: slot.ships.map((ship) => ({
        id: ship.id,
        card: inPlayRowOf(ship) ?? {},
        crew: rows(ship.crew ?? []),
        ...(table.turnTimed?.some((t) => t.targetId === ship.id && t.hostUsed) ? { hostUsed: true as const } : {}),
      })),
    })),
    core: rows(table.core),
  };
}

/**
 * Where `card` may be played on `table`: the away teams and ship rows by mission slot, the crews by the
 * ship's instance id; null for a card that is no personnel, ship or equipment.
 */
export const playPlacesOf = (card: PlaceCardRow, table: TableState): PlayPlaces | null => playPlacesOfRow(card, placeTableOf(table));

/**
 * The affiliation a play of `card` that lands at `zone` makes it (#3091, `playedBecomesOf`), read on `table`, the table
 * before the play: a crew or an away team its own text adds; undefined for any other.
 */
export function playedAffiliationOf(card: PlaceCardRow, table: TableState, zone: TableZone): string | undefined {
  if (typeof zone !== 'object') return undefined;
  if (zone.zone === 'crew') return playedBecomesOf(card, placeTableOf(table), { crew: zone.shipId });
  if (zone.zone === 'missionPile' && zone.pile === 'awayTeam')
    return playedBecomesOf(card, placeTableOf(table), { awayTeam: zone.missionIndex });
  return undefined;
}

/** The ship whose host clause of one play each turn a play of `card` that lands at `zone` uses (#3091), or undefined. */
export const hostUsedOf = (card: PlaceCardRow, table: TableState, zone: TableZone): string | undefined =>
  typeof zone === 'object' && zone.zone === 'crew' && usesHostOfTurn(card, placeTableOf(table), zone.shipId) ? zone.shipId : undefined;
