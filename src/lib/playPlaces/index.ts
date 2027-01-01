// Where a personnel, a ship or an equipment may be played on the practice table (#1855): the away teams,
// the crews and the ship rows its play may land in. Pure: it reads a narrow shape of the table
// (`PlaceTable`, which `src/app/decks/practice/playPlaces.ts` builds from a `TableState`) and changes
// nothing. The sources, any of which makes a place eligible:
//
// - the headquarters rules (`headquarters.ts`) of each slot whose mission is a headquarters: a personnel
//   or an equipment there may join its away team and the crew of each ship on its ship row, a ship its
//   ship row;
// - a mission's own "you may play … here" (Curnab Sector) and a ship's own "you may play … aboard this
//   ship" (U.S.S. Relativity), with their conditions;
// - a card placed on a mission, its "you may play … at this mission" (#3259, To Rule in Hell on Ceti Alpha V);
// - the played card's own text: "aboard your [X] ship", "aboard your {Ship}", "at your {Mission}",
//   "to the same mission as your {Ship}" (`parse.ts`);
// - a `playPlace` permission row of the card (#1917), "may (and must) play to {Ba'ku Planet}": the slot of that
//   mission, and then no other source;
// - `PLACE_MODELS`, by title, for the texts the parser does not read: the `place` abilities of the card definitions
//   (`src/lib/cards/`), which take their tests from `words.ts`; a card of the core adds places for another card's play
//   with its `grants` (Captain on the Bridge, Regeneration Alcoves), and a personnel in play where he is, with his
//   `besideThis` (Noonien Soong Often-Wrong).
//
// A cost the text names ("at cost +2") stays with the cost registry: a text with a cost and no place adds
// no place. A clause whose condition the parser cannot read adds none either (`parse.ts`).

import { indexOf } from '../cards';
import { modifierRowsOf } from '../modifiers';
import { headquartersSlots } from './headquarters';
import { placeClausesOf, type CardSpec, type OwnPlace, type PlaceCardRow, type PlaceClause, type PlaceCondition } from './parse';
import { hasIcon, isHeadquarters, isPlanet, slotsWhere, specMatches, str, titleMatches, titleOf, typeOf } from './words';

export { hasIcon, specMatches, titleMatches } from './words';

export type { PlaceCardRow } from './parse';

/** A ship on a ship row: its instance id, its card and the cards of its crew. */
export interface PlaceShip {
  id: string;
  card: PlaceCardRow;
  crew: PlaceCardRow[];
  /** Its own host clause of one play each turn is used this turn (#3091, `TimedChange.hostUsed`). */
  hostUsed?: true;
}

/** One mission slot as the model reads it. */
export interface PlaceSlot {
  mission: PlaceCardRow | null;
  completed: boolean;
  awayTeam: PlaceCardRow[];
  ships: PlaceShip[];
  /** The cards placed on its mission (#3259), To Rule in Hell on Ceti Alpha V. */
  placedOn?: PlaceCardRow[];
}

/** The table as the model reads it: the slots, and the cards of the core for "you command". */
export interface PlaceTable {
  slots: PlaceSlot[];
  core: PlaceCardRow[];
  /**
   * A table built from a deck (`deck.ts`), not from a game: a condition on where a ship is or whether a mission is
   * complete holds, because some game may make it hold.
   */
  optimistic?: boolean;
}

/** Where a card may be played: away teams and ship rows by slot index, crews by the ship's instance id. */
export interface PlayPlaces {
  awayTeams: Set<number>;
  crews: Set<string>;
  shipRows: Set<number>;
}

/** The cards the player commands: the away teams, the ships, their crews and the core. */
const commandedOf = (table: PlaceTable): PlaceCardRow[] => [
  ...table.slots.flatMap((s) => [...s.awayTeam, ...s.ships.flatMap((ship) => [ship.card, ...ship.crew])]),
  ...table.core,
];

/** Where a condition is read: the table, and the slot and ship of the host when it has one. */
interface ConditionScope {
  table: PlaceTable;
  slot?: PlaceSlot;
}

/** The conditions only a game answers: where a ship is, and whether a mission is complete. */
const GAME_CONDITIONS: ReadonlySet<PlaceCondition['kind']> = new Set([
  'shipAtIcon',
  'shipAtRegion',
  'shipAtMissionType',
  'missionComplete',
  'commandsCompletedRegion',
]);

function conditionHolds(c: PlaceCondition, { table, slot }: ConditionScope): boolean {
  if (table.optimistic && GAME_CONDITIONS.has(c.kind)) return true;
  switch (c.kind) {
    case 'noHeadquarters':
      return !table.slots.some((s) => isHeadquarters(s.mission));
    case 'commandsIcons':
      return commandedOf(table).some((card) => typeOf(card) === c.type && c.icons.every((i) => hasIcon(card, i)));
    case 'commandsTitle':
      return commandedOf(table).some((card) => titleMatches(card, c.title));
    case 'shipAtIcon':
      return !!slot && hasIcon(slot.mission, c.icon);
    case 'shipAtRegion':
      return !!slot && str(slot.mission?.keywords).includes(`region: ${c.region}`);
    case 'shipAtMissionType':
      return !!slot && str(slot.mission?.missiontype ?? slot.mission?.mission) === (c.missionType === 'space' ? 's' : 'p');
    case 'missionComplete':
      return !!slot?.completed;
    case 'commandsCompletedRegion':
      return table.slots.some((s) => s.completed && str(s.mission?.keywords).includes(`region: ${c.region}`));
    case 'commandsOnlyMission': {
      const ofQuadrant = table.slots.filter((s) => hasIcon(s.mission, c.icon));
      return ofQuadrant.length === 1 && titleMatches(ofQuadrant[0].mission, c.title);
    }
  }
}

type HostClause = Extract<PlaceClause, { kind: 'here' | 'aboardThisShip' }>;

/** A mission's "… here" clauses, or a ship's "… aboard this ship". */
const hostClausesOf = (card: PlaceCardRow | null, kind: HostClause['kind']): HostClause[] =>
  placeClausesOf(str(card?.gametext)).flatMap((c) => (c.kind === kind ? [c] : []));

const emptyPlaces = (): PlayPlaces => ({ awayTeams: new Set(), crews: new Set(), shipRows: new Set() });

/** The places of a slot for a card: its away team and the crews of its ships, or its ship row for a ship. */
function addSlot(places: PlayPlaces, table: PlaceTable, index: number, card: PlaceCardRow): void {
  if (typeOf(card) === 'ship') {
    places.shipRows.add(index);
    return;
  }
  places.awayTeams.add(index);
  for (const ship of table.slots[index].ships) places.crews.add(ship.id);
}

function addOwnPlace(places: PlayPlaces, table: PlaceTable, card: PlaceCardRow, place: OwnPlace): void {
  switch (place.kind) {
    case 'aboardIconShip':
      if (typeOf(card) === 'ship') return;
      table.slots.forEach((slot) => {
        if (place.missionIcon && hasIcon(slot.mission, place.missionIcon.icon) === place.missionIcon.not) return;
        for (const ship of slot.ships) {
          if (place.without && hasIcon(ship.card, place.without)) continue;
          const has = place.any.some((icons) => icons.every((i) => hasIcon(ship.card, i)));
          if (has !== place.not) places.crews.add(ship.id);
        }
      });
      return;
    case 'aboardShip':
      if (typeOf(card) === 'ship') return;
      for (const ship of table.slots.flatMap((s) => s.ships)) if (titleMatches(ship.card, place.title)) places.crews.add(ship.id);
      return;
    case 'atMission':
      for (const i of slotsWhere(
        table,
        (s) =>
          !!s.mission &&
          (place.title === null || titleMatches(s.mission, place.title)) &&
          place.icons.every((ic) => hasIcon(s.mission, ic)),
      ))
        addSlot(places, table, i, card);
      return;
    case 'sameMissionAsShip':
      for (const i of slotsWhere(table, (s) => s.ships.some((ship) => titleMatches(ship.card, place.title))))
        addSlot(places, table, i, card);
      return;
  }
}

/** A model of the texts the parser does not read, by whole title (`cardTitleOf`, any case). */
export interface PlaceModel {
  title: string;
  /** The places the played card's own text adds. */
  places?: (card: PlaceCardRow, table: PlaceTable, add: PlaceAdder) => void;
  /**
   * The places a card of this title in the core, a mission of the player's (#2857, Obatta Cluster), or a card placed on
   * one (#3277, Hijacked Prototype), adds for the played card `card` (#2481): "You may play a Commander that
   * corresponds with your ship aboard that ship." (Captain on the Bridge). Each copy adds the same places.
   */
  grants?: (card: PlaceCardRow, table: PlaceTable, add: PlaceAdder) => void;
  /**
   * Whether a card of this title on the table lets the player play `card` where it is (#3075, Noonien Soong Often-Wrong's
   * "While this personnel is on a planet or aboard a ship, you may play Androids on that planet or ship."): the away team
   * it is in, at a planet mission, or the crew of the ship it is aboard. Not while it is stopped: "You cannot use the game
   * text … of any of your personnel or ships that are stopped." (Glossary › stopped, p. 20)
   */
  besideThis?: (card: PlaceCardRow) => boolean;
  /** The crews a ship of this title on the table takes for `card`. */
  aboard?: (card: PlaceCardRow, table: PlaceTable, ship: PlaceShip, slotIndex: number) => boolean;
  /**
   * The cards a card's own host clause takes, "you may play [Kli] personnel and equipment aboard this ship" (#3072, I.K.S.
   * Voq'leng Ship of Prophecy). The table reads them from the game text (`placeClausesOf`), so this adds no place: it is
   * the definition's record that the parser reads the clause it quotes.
   */
  hosts?: CardSpec[];
  /**
   * The places of the card's own clause the parser reads, "you may play this ship at your [DQ] mission" (#3074, the same
   * ship): a record for the definition, as `hosts` is.
   */
  own?: OwnPlace[];
  /** A headquarters mission's rule (#2106): the cards it lets the player play there (`headquarters.ts`). */
  headquarters?: CardSpec[];
  /** The icons a card gains while a headquarters' rule reads it: Bajor Terok Nor's "[AU]". */
  gains?: (card: PlaceCardRow) => string[];
  /** A `reportsto:` value for a deck with no headquarters, which the card grants (#2107): `headquarters.ts`. */
  reportsTo?: NoHeadquartersOption;
  /**
   * The affiliation the card becomes when it is played at a place its own `places` add (#3091, Danara Pel Loving Life's
   * "(She becomes [NA].)"), lowercased as the card data writes it: `playedBecomesOf`.
   */
  becomes?: string;
}

/**
 * A no-headquarters `reportsto:` value (#2107), "While you do not command a headquarters mission, you may play this ship
 * at {Caretaker's Array}.": the cards the granting card lets the player play, offered in a deck that holds the card in
 * its draw deck and the mission `at`. A card whose own text plays it at that mission, "you may play this ship at
 * {Caretaker's Array}", is one of them too. A card that only adds its cards to another card's value has no `label`.
 */
export interface NoHeadquartersOption {
  /** The value in display case, "Caretaker's Array Voyager": the typeahead's; lowercased, the search's. */
  name: string;
  /** The deck builder's label, "Caretaker's Array (Voyager)". */
  label?: string;
  /** The mission the deck must hold. */
  at?: string;
  cards: CardSpec[];
}

/** The adders a `PlaceModel` uses: a slot's away team and crews (or ship row, for a ship), or one crew. */
export interface PlaceAdder {
  slot: (index: number) => void;
  crew: (shipId: string) => void;
}

export const PLACE_MODELS: PlaceModel[] = [
  // Every row is in the card definitions (#2002). Read by title, one model per title: order does not matter.
  ...indexOf('place'),
];

// A model that reads a played card, a crew or a core card's grant; a headquarters' rule and a `reportsTo` value are
// `headquarters.ts`'s.
const PLAYED_MODELS = PLACE_MODELS.filter((m) => m.places || m.aboard || m.grants || m.besideThis);

const modelOf = (title: string): PlaceModel | undefined => PLAYED_MODELS.find((m) => m.title.toLowerCase() === title.toLowerCase());

/** The titles of the `PLACE_MODELS` that read a played card, a crew or a core card's grant. */
export const PLACE_MODEL_TITLES: ReadonlySet<string> = new Set(PLAYED_MODELS.map((m) => m.title));

const adderOf = (places: PlayPlaces, table: PlaceTable, card: PlaceCardRow): PlaceAdder => ({
  slot: (i) => addSlot(places, table, i, card),
  crew: (id) => places.crews.add(id),
});

// The "you may play … aboard this ship" clauses of `ship` that take `card` now; one of a play each turn not once it is used.
const hostClausesFor = (card: PlaceCardRow, table: PlaceTable, slot: PlaceSlot, ship: PlaceShip) =>
  hostClausesOf(ship.card, 'aboardThisShip').filter(
    (c) =>
      !(c.kind === 'aboardThisShip' && c.oncePerTurn && ship.hostUsed) &&
      c.conditions.every((cond) => conditionHolds(cond, { table, slot })) &&
      c.cards.some((s) => specMatches(s, card)),
  );

/**
 * Whether a play of `card` into the crew of the ship `crew` on `table`, the table before the play, uses that ship's host
 * clause of one play each turn (#3091, U.S.S. Enterprise-C Temporal Linchpin): "You may do this only once each turn."
 */
export const usesHostOfTurn = (card: PlaceCardRow, table: PlaceTable, crew: string): boolean =>
  table.slots.some((slot) =>
    slot.ships.some(
      (ship) => ship.id === crew && hostClausesFor(card, table, slot, ship).some((c) => c.kind === 'aboardThisShip' && c.oncePerTurn),
    ),
  );

/** Where a play lands: the away team of a slot, or the crew of a ship. */
export type PlayedAt = { awayTeam: number } | { crew: string };

/**
 * The affiliation `card` becomes when it is played at `at` on `table`, the table before the play (#3091): its model's
 * `becomes`, when its own `places` add that place, and the mission there is no headquarters. Danara Pel Loving Life's
 * "You may play this personnel aboard the same ship or on the same planet where you command The Doctor. (She becomes
 * [NA].)": the [NA] is the play of that text's, and at a headquarters mission she is played by the mission's rule
 * ("Personnel, Ships, and Equipment are played at a headquarters mission if that mission's game text allows those cards
 * to be played there.", Playing and Drawing Cards › Playing Specific Kinds of Cards, p. 9), so she keeps her own.
 */
export function playedBecomesOf(card: PlaceCardRow, table: PlaceTable, at: PlayedAt): string | undefined {
  const model = modelOf(titleOf(card));
  if (!model?.becomes || !model.places) return undefined;
  const places = emptyPlaces();
  model.places(card, table, adderOf(places, table, card));
  const index = 'awayTeam' in at ? at.awayTeam : table.slots.findIndex((s) => s.ships.some((ship) => ship.id === at.crew));
  const added = 'awayTeam' in at ? places.awayTeams.has(at.awayTeam) : places.crews.has(at.crew);
  return added && index >= 0 && !isHeadquarters(table.slots[index].mission) ? model.becomes : undefined;
}

/**
 * Where `card` may be played on `table`, or null for a card that is no personnel, ship or equipment. A
 * card with no eligible place gives three empty sets.
 */
export function playPlacesOfRow(card: PlaceCardRow, table: PlaceTable): PlayPlaces | null {
  const type = typeOf(card);
  if (type !== 'personnel' && type !== 'ship' && type !== 'equipment') return null;
  const places = emptyPlaces();
  const add = adderOf(places, table, card);

  const title = titleOf(card);
  // "May (and must) play to {Ba'ku Planet}" (#1917): the slot of that mission, and no other place.
  const mustPlayTo = modifierRowsOf(title).flatMap((r) =>
    r.source === 'played' && r.changes.playPlace === 'forbid' && r.playTo ? [r.playTo] : [],
  );
  if (mustPlayTo.length) {
    for (const i of slotsWhere(table, (s) => mustPlayTo.some((m) => titleMatches(s.mission, m)))) add.slot(i);
    return places;
  }

  for (const i of headquartersSlots(table, card)) add.slot(i);

  const model = modelOf(title);
  if (model?.places) model.places(card, table, add);
  else {
    for (const clause of placeClausesOf(str(card.gametext))) {
      if (clause.kind !== 'own' || !clause.conditions.every((c) => conditionHolds(c, { table }))) continue;
      for (const place of clause.places) addOwnPlace(places, table, card, place);
    }
  }

  // "Personnel, Ships, and Equipment are played at a headquarters mission if that mission's game text allows those
  // cards to be played there." (Playing and Drawing Cards › Playing Specific Kinds of Cards, p. 9) A card of the core
  // may allow another place, as its text says (#2481).
  // So may a mission (#2857), and a card placed on a mission (#3277), Hijacked Prototype's "You may play {U.S.S.
  // Prometheus} at this mission."
  const granting = [...table.core, ...table.slots.flatMap((s) => [...(s.mission ? [s.mission] : []), ...(s.placedOn ?? [])])];
  for (const title of new Set(granting.map((c) => titleOf(c)))) modelOf(title)?.grants?.(card, table, add);

  table.slots.forEach((slot, i) => {
    if (type !== 'ship') {
      const takes = (group: PlaceCardRow[]) => group.some((c) => !c.stopped && modelOf(titleOf(c))?.besideThis?.(card));
      if (isPlanet(slot.mission) && takes(slot.awayTeam)) places.awayTeams.add(i);
      for (const ship of slot.ships) if (takes(ship.crew)) places.crews.add(ship.id);
    }
    const here = hostClausesOf(slot.mission, 'here');
    if (here.some((c) => c.conditions.every((cond) => conditionHolds(cond, { table, slot })) && c.cards.some((s) => specMatches(s, card))))
      add.slot(i);
    // A card placed on the mission plays "at this mission" (#3259): To Rule in Hell's "You may play [NA] Genetically
    // Enhanced personnel and equipment at this mission." The practice table read only the mission's own text, so a Khan
    // deck with no headquarters had no place for any of its personnel or equipment.
    const atThis = (slot.placedOn ?? []).flatMap((c) =>
      placeClausesOf(str(c.gametext)).flatMap((cl) => (cl.kind === 'atThisMission' ? [cl] : [])),
    );
    if (
      atThis.some((c) => c.conditions.every((cond) => conditionHolds(cond, { table, slot })) && c.cards.some((s) => specMatches(s, card)))
    )
      add.slot(i);
    if (type === 'ship') return;
    for (const ship of slot.ships) {
      const shipModel = modelOf(titleOf(ship.card));
      if (shipModel?.aboard) {
        if (shipModel.aboard(card, table, ship, i)) places.crews.add(ship.id);
        continue;
      }
      if (hostClausesFor(card, table, slot, ship).length) places.crews.add(ship.id);
    }
  });
  return places;
}
