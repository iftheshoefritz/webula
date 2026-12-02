// The deck builder's side of the play-place model (#2108): the `PlaceTable` of a deck, and whether a card may be
// played anywhere on it. `playable:currentDeck` (`filterCards.ts`) reads it, beside the `reportsto:` values of the
// deck. The practice table builds its own table from a game (`src/app/decks/practice/playPlaces.ts`).
//
// A deck is every game it could give, so the table holds all of it at once:
// - one slot for each mission of the deck, or one slot with no mission for a deck that holds none;
// - every ship of the deck on every slot, so "to the same mission as your {Enterprise}" finds its ship anywhere;
// - every personnel and equipment of the deck in the crew of every ship and in the core, so the "you command" conditions
//   and a `place` ability that reads a crew (Spock Experienced Officer) read the deck. A card counts among its own
//   deck's crew: a second copy may be aboard.
//
// The table is `optimistic`: a condition only a game answers (where a ship is, whether a mission is complete) holds.
// "While you do not command a headquarters mission" and "while you command …" are read from the deck, because a deck
// that holds a headquarters mission commands it in every game.

import { playPlacesOfRow, type PlaceCardRow, type PlaceTable } from './index';
import { typeOf } from './words';

/** The table of a deck, as the play-place model reads it. */
export function deckPlaceTableOf(deckRows: PlaceCardRow[]): PlaceTable {
  const missions = deckRows.filter((r) => typeOf(r) === 'mission');
  const ships = deckRows.filter((r) => typeOf(r) === 'ship');
  const crew = deckRows.filter((r) => typeOf(r) === 'personnel' || typeOf(r) === 'equipment');
  return {
    slots: (missions.length ? missions : [null]).map((mission, i) => ({
      mission,
      completed: false,
      awayTeam: [],
      ships: ships.map((card, j) => ({ id: `${i}:${j}`, card, crew })),
    })),
    core: crew,
    optimistic: true,
  };
}

/** Whether `card` may be played at some place of a deck's table. */
export function playableOnDeck(card: PlaceCardRow, table: PlaceTable): boolean {
  const places = playPlacesOfRow(card, table);
  return !!places && places.awayTeams.size + places.crews.size + places.shipRows.size > 0;
}
