// The table view (#1875, part 1 of #1862): one plain description of the player's table that the cost, play,
// range, attribute and bot readers will share, its selectors, and the conditions of the card texts built from
// them. It imports no React and nothing of the practice table (#1298); `tableViewOf` in
// `src/app/decks/practice/tableView.ts` builds it from a `TableState`. `costFactsOf` projects `CostFacts` from it,
// and the cost models evaluate its conditions over their `CostFacts` (#1876); the bot's table input is a
// projection of it (#1879); the conditions of the "when you play" models and the mission readers of the practice
// table (the missions' spends of counters, the completion effects, the cards in play) read it too (#1877); the range,
// span and attribute models read it in place of `RangeTable` and `AttributeTable` (#1878).
//
// "Command" keeps the two meanings the readers of today give it (`docs/ubiquitous-language.md`): the cost and
// play models count only the unstopped personnel, and the range, attribute and bot readers count the stopped
// ones too. So every selector of personnel takes `unstopped`, never a default. The brig is outside every
// selector; the view keeps it, with its ownership gap ("in play").

import { cardTitleOf, rowCardTitleOf } from './cardTitle';
import { isCommanderOf } from './commander';
import { BOT_SKILLS, SKILL_INDEX } from './dilemmaBot/requirements';
import { SKILLS } from './missionRequirements';
import type { PartnerTraits } from './dilemmaBot/gains';
import type { BotPileInfo } from './dilemmaBot/botPiles';
import { differentAffiliations, type CostTurnPlay, type PendingDiscount } from './costModels/model';
import type { AmountQuantity, TimedChange } from './modifiers/model';

/** A row of the card data, lowercased by `parseCardData`, with its `originalName`. */
/** Every "Region: <name>." clause of a mission's keywords, lowercased (#1696): "Region: Bajor System." gives "bajor system". */
export const regionsOf = (keywords: string): string[] =>
  [...keywords.toLowerCase().matchAll(/region:\s*([^.;]+)/g)].map((m) => m[1].trim());

export type ViewRow = any;

/** Any card of the view: its instance id, its title (`cardTitleOf` of `cardDisplayName`) and its row. */
export interface ViewCard {
  id: string;
  /**
   * The name less its version suffix, in the case of the card data's `originalName`: the card title and the
   * subtitle together, "Remus Watch Post", the key of the per-title registries.
   */
  title: string;
  /**
   * The card title alone, lowercased (`rowCardTitleOf`, #1974): "remus". A card names another by it. Absent, as
   * in a test's hand-built view, it is read from `row`.
   */
  cardTitle?: string;
  /** The lowercased type, "personnel". */
  type: string;
  /** The printed cost, 0 when it has none. */
  cost: number;
  row: ViewRow;
  /** The cards placed on it. */
  placedOn: ViewCard[];
  /** The title the card named, by a `nameCard` step (#1789, #2024), `CardInstance.named`. Absent: none. */
  named?: string;
  /** The turn a `nameDilemma` cost choice named `named` in (#2141), `CardInstance.namedTurn`. Absent: another name. */
  namedTurn?: number;
  /** A card placed on a core card from outside play (#1943), `CardInstance.notInPlay`. Absent: in play. */
  notInPlay?: true;
  /** A card beneath a mission that the player does not own (#2624, `ownerOf`), set there only. Absent: the player's own. */
  notOwned?: true;
  /** The turn it was placed on the core card it is on (#2738), `CardInstance.placedTurn`. Absent: none recorded. */
  placedTurn?: number;
  /**
   * A ship whose crew staffs it (#2738, `isStaffed`), read for a ship placed on a core card, and for a ship of a ship row
   * (#2942, Diplomatic Envoy's "if this ship is staffed"). Absent: not staffed.
   */
  staffed?: true;
}

/** A personnel or an equipment of an away team or a crew, or a ship of a ship row: its traits and its place. */
export interface ViewTableCard extends ViewCard, Omit<PartnerTraits, 'type'> {
  unique: boolean;
  stopped: boolean;
  /** The mission slot it stands at. */
  missionIndex: number;
  /** The ship whose crew it is in; absent in an away team and for a ship. */
  shipId?: string;
  /** A card the player commands but does not own (#2461, `ownerOf`). Absent: the player's own. */
  notOwned?: true;
}

export interface ViewShip extends ViewTableCard {
  crew: ViewTableCard[];
}

/** An event the player commands (#1749): in the core, or placed on a mission card or a ship. */
export interface ViewEvent extends ViewCard {
  /** The keywords, lowercased, each once: "assault". */
  keywords: string[];
  place: 'core' | 'missionCard' | 'ship';
  /** The slot of the mission card or the ship it is placed on. */
  missionIndex?: number;
  /** The ship it is placed on. */
  shipId?: string;
}

/** A mission slot, with the fields of `CostMission` and the cards of the slot. */
export interface ViewMission {
  index: number;
  /** A slot with no mission card. */
  empty: boolean;
  completed: boolean;
  flipped: boolean;
  /** The mission card, null in an empty slot. */
  card: ViewCard | null;
  /** The display name, "Celtris III" ("" in an empty slot). */
  name: string;
  /** The card title of the mission card, lowercased (`rowCardTitleOf`): "celtris iii" ("" in an empty slot). */
  cardTitle?: string;
  /** The requirement text, lowercased, as the cards in play change it (`requirementTextsOf`, Crescent Nebula). */
  requirements: string;
  points: number;
  /** The first letter of the `missiontype`: "p", "s", "h", or "" in an empty slot. */
  type: string;
  /** The icons of its affiliation field, "[fed]". */
  icons: string[];
  quadrant: string;
  /** Every "Region: <name>." of its keywords, lowercased. */
  regions: string[];
  /** Every keyword of the mission card in play, lowercased (#2877): "mirror". */
  keywords?: string[];
  /** The printed span of the mission card (#2599); the move models change a move's total, not a mission's span. */
  span?: number;
  underMission: ViewCard[];
  /** The cards placed on the mission card. */
  placedOn: ViewCard[];
  /** The personnel and the equipment of the away team. */
  awayTeam: ViewTableCard[];
  /** The ships of the ship row, each with its crew. */
  ships: ViewShip[];
}

export interface ViewPileCard extends ViewCard {
  /** A card of the discard pile marked removed from the game. */
  removedFromGame?: boolean;
}

/** The dilemma being faced (#2824, `facedDilemmaOf`), as a personnel's protection from some dilemmas reads it: its printed cost. */
export interface FacedDilemma {
  title: string;
  cost: number;
  consume: boolean;
}

export interface TableView {
  /** Every mission slot, the empty ones too, by index. */
  missions: ViewMission[];
  /** The core, each card with the cards placed on it. */
  core: ViewCard[];
  hand: ViewPileCard[];
  discard: ViewPileCard[];
  drawDeck: ViewPileCard[];
  dilemmaPile: ViewPileCard[];
  /** The dilemma pile is the bot's, the opponent's (#1738). */
  dilemmaPileIsBot: boolean;
  /** The brig, which no selector reads: the table does not know whose card it holds. */
  brig: ViewCard[];
  /** The events the player commands (#1749): never the brig, never an event placed on a core card. */
  events: ViewEvent[];
  score: number;
  turn: number;
  segment: 'playAndDraw' | 'orders' | 'discard';
  rangeUsed: Record<string, number>;
  /** The span reductions of "once each turn" applied this turn (#2957), by `spanOnceKeyOf`; absent: none. */
  spanOnce?: string[];
  botPile?: BotPileInfo;
  /** From the log: the plays of the turn so far (#1703), as the caller gives them. */
  plays: CostTurnPlay[];
  /** From the log: the pending discounts of the turn, as the caller gives them. */
  pending: PendingDiscount[];
  /** The changes an ability made for the rest of the attempt (#1835), from `Attempt.timed`; absent: none. */
  timed?: TimedChange[];
  /**
   * The mission attempt under way (#2926): its slot, and for a space attempt the ship the personnel attempt aboard. Read
   * by "while your personnel are attempting this mission aboard a ship …". `began` (#2927): how many unstopped personnel
   * attempted as it began (`Attempt.began`), read by "When you begin a mission attempt here involving ten or more
   * personnel … until the end of that mission attempt"; absent before the attempt is on the table. `beganBeneath`
   * (#2928): how many dilemmas were beneath the player's missions as it began (`Attempt.beganBeneath`). Absent: no attempt.
   */
  attempt?: { missionIndex: number; shipId?: string; began?: number; beganBeneath?: number; faced?: FacedDilemma };
  /**
   * From the log, as the caller gives them (#2189): the mission slots the player attempted this turn and those whose
   * mission card turned over this turn. Absent: none.
   */
  thisTurn?: TurnMissionFacts;
  /**
   * From the log, as the caller gives them (#2561): the mission slots the player completed this game, in the order of
   * the completions. Absent: none known.
   */
  completions?: number[];
  /** From the log, as the caller gives it (#2874): the counters the player has left this turn. Absent: not known. */
  countersLeft?: number;
  /**
   * The cards involved in a combat in progress (#3066), by instance id, read by "while in combat"; its `ships` are
   * empty. Absent: none. An engagement is not a combat (pp. 13–14): its cards are in `inEngagement`.
   */
  inCombat?: { personnel: string[]; ships: string[] };
  /**
   * The personnel that count as in combat for the cards `sources` only (#3272), by instance id: "may use Hand Weapons as
   * if they were in combat" while a personnel attempts a mission (`asIfInCombatOf`). Read by the Hand Weapons'
   * `strengthInCombat`, not by `inCombat`, so no text that waits for a combat, or reads one, sees it. Absent: none.
   */
  asIfInCombat?: { personnel: string[]; sources: string[] }[];
  /** The ships involved in an engagement in progress and the personnel aboard them (#3066), by instance id. Absent: none. */
  inEngagement?: { personnel: string[]; ships: string[] };
}

/**
 * The type of the first mission the player completed this game (#2561, Disinterested Visitant's "if the first mission
 * you completed this game was a space mission"): "p", "s" or "h", from the view's `completions`; undefined with none.
 */
export function firstCompletedMissionType(view: TableView): string | undefined {
  const first = view.completions?.[0];
  return first === undefined ? undefined : view.missions[first]?.type || undefined;
}

/** The facts of the current turn that a condition reads of the missions (#2189), by slot index. */
export interface TurnMissionFacts {
  attempted: number[];
  flipped: number[];
  /**
   * The card titles, lowercased, of the cards the player downloaded this turn (#2958), Tuvok Coldly Logical Soldier's
   * "you have not downloaded a card titled Tuvok this turn". Absent: not read, as none.
   */
  downloaded?: string[];
}

// The sources (#1876). A selector and a condition read a table through a `TableSource`: a `TableView`, or an
// adapter over the `CostFacts` a cost model holds (`costFactsSource` in `costModels/factsSource.ts`), which
// has no place for `commanded` and no view to build. Each source gives the raw lists; the selectors below
// filter them, so the trait matching is one function for both.

/** A personnel as every source holds it: its printed traits, and what the source knows of its place. */
export interface SourcePersonnel extends Omit<PartnerTraits, 'type'> {
  type?: string;
  unique?: boolean;
  id?: string;
  title?: string;
  /** The card title alone, lowercased (`rowCardTitleOf`), as `ViewCard.cardTitle`. */
  cardTitle?: string;
  stopped?: boolean;
  missionIndex?: number;
  shipId?: string;
  /** A personnel the player commands but does not own (#2461). Absent: the player's own. */
  notOwned?: true;
  /** The printed cost (#2623, Enduring Love). Absent: unknown, as 0. */
  cost?: number;
}

/** A ship of a ship row as every source holds it. */
export interface SourceShip {
  id: string;
  title: string;
  /** The card title alone, lowercased (`rowCardTitleOf`): a Commander keyword names it. Absent: `cardTitleOf` of `title`. */
  cardTitle?: string;
  affiliation: string;
  icons: string[];
  keywords?: string[];
  missionIndex?: number;
}

/** An event the player commands as every source holds it. */
export interface SourceEvent {
  title: string;
  keywords: string[];
  id?: string;
}

/** A mission slot as every source holds it. */
export interface SourceMission {
  index: number;
  empty: boolean;
  completed: boolean;
  flipped?: boolean;
  name: string;
  /** The card title alone, lowercased (`rowCardTitleOf`): "bajor". Absent, it is `cardTitleOf` of `name`. */
  cardTitle?: string;
  requirements: string;
  points: number;
  type: string;
  icons: string[];
  quadrant: string;
  regions: string[];
  /** Its keywords, lowercased (#2877, `PerMissionTest.keyword`); absent, none. */
  keywords?: string[];
  /** Its printed span (#2599); absent, 0. */
  span?: number;
}

/** A card of the core: its title, its type and keywords, lowercased (each as printed, not de-duplicated), its printed cost and the number of cards placed on it. */
export interface SourceCoreCard {
  id?: string;
  title: string;
  type: string;
  keywords: string[];
  cost: number;
  placed: number;
  /**
   * The staffed ships placed on it before this turn (#2738, `ViewCard.staffed` and `placedTurn`), Silent Strike's "a
   * staffed ship that has been on {Engage Cloak} since the start of your turn". Absent: none.
   */
  earlierStaffedShips?: number;
}

/**
 * The staffed ships of `placedOn` placed there before the turn `turn` (#2738): on a solo table every turn is the
 * player's, so "since the start of your turn" is an earlier turn. A ship with no turn recorded, from a save before
 * #2738, counts as placed earlier.
 */
export const earlierStaffedShipsOf = (placedOn: readonly ViewCard[], turn: number): number =>
  placedOn.filter((p) => p.type === 'ship' && p.staffed && (p.placedTurn === undefined || p.placedTurn < turn)).length;

export interface TableSource {
  /**
   * The personnel of every away team and crew, by slot; with `unstopped`, the unstopped ones only. `at` is the
   * slot the query asks for, which the selector filters on; a source may read another list for it.
   */
  personnelOf: (unstopped: boolean, at?: number) => SourcePersonnel[];
  shipsOf: () => SourceShip[];
  eventsOf: () => SourceEvent[];
  /** Every mission slot, the empty ones too, by index. */
  missionsOf: () => SourceMission[];
  coreOf: () => SourceCoreCard[];
  /** The plays of the turn so far, oldest first. */
  playsOf: () => CostTurnPlay[];
  /** The number of personnel in the player's brig, their captives (#2637). */
  captivesOf: () => number;
  /** The player's score (#2638, #2457); undefined when a `CostFacts` gives none. */
  scoreOf: () => number | undefined;
  /** The counters the player has left this turn (#2874), from the log; undefined when the caller gives none. */
  countersLeftOf: () => number | undefined;
}

/** What a selector or a condition reads: a table view, or another source. */
export type TableReader = TableView | TableSource;

const text = (v: unknown): string => String(v ?? '').toLowerCase();

const coreKeywordsOf = (row: ViewRow): string[] =>
  text(row?.keywords)
    .split('.')
    .map((k) => k.trim())
    .filter(Boolean);

/** The source of a table view. */
export const viewSource = (view: TableView): TableSource => ({
  personnelOf: (unstopped) => view.missions.flatMap(slotTableCards).filter((p) => p.type === 'personnel' && (!unstopped || !p.stopped)),
  shipsOf: () => view.missions.flatMap((m) => m.ships),
  eventsOf: () => view.events,
  missionsOf: () => view.missions,
  coreOf: () =>
    view.core.map((c) => ({
      id: c.id,
      title: c.title,
      type: c.type,
      keywords: coreKeywordsOf(c.row),
      cost: c.cost,
      placed: c.placedOn.length,
      ...(earlierStaffedShipsOf(c.placedOn, view.turn) ? { earlierStaffedShips: earlierStaffedShipsOf(c.placedOn, view.turn) } : {}),
    })),
  playsOf: () => view.plays,
  captivesOf: () => view.brig.filter((c) => c.type === 'personnel').length,
  scoreOf: () => view.score,
  countersLeftOf: () => view.countersLeft,
});

const isSource = (r: TableReader): r is TableSource => typeof (r as TableSource).personnelOf === 'function';

/** The source of `r`. */
export const sourceOf = (r: TableReader): TableSource => (isSource(r) ? r : viewSource(r));

// The selectors.

/** An icon as the card data holds it, "[pa]", from "[Pa]" or "pa". */
const iconToken = (icon: string): string => {
  const i = icon.toLowerCase();
  return i.startsWith('[') ? i : `[${i}]`;
};

export interface TraitQuery {
  /** The lowercased affiliation, whole: "federation". */
  affiliation?: string;
  /** A species, whole and lowercased: "borg". */
  species?: string;
  /** A skill of `BOT_SKILLS`: "treachery". */
  skill?: string;
  /** Any one of these skills of `BOT_SKILLS` (#1868): "honor", "treachery". */
  anySkill?: string[];
  /** A keyword, whole and lowercased: "dissident". */
  keyword?: string;
  /** An icon: "[tng]" or "tng". */
  icon?: string;
  /** At this mission slot. */
  at?: number;
}

/**
 * How one reader reads the traits of its cards (#1868): `C` is what it holds, `k` the card within it. The
 * printed traits read the same for every reader; the skills are the reader's own, so a dilemma reads them
 * through `PlayState.skill`, with its blocked skills and its `skillRead`, and the table view the printed ones.
 * A list absent is empty.
 */
export interface TraitAccess<C> {
  affiliation: (c: C, k: number) => string;
  species: (c: C, k: number) => readonly string[] | undefined;
  /** The skill of index `i` of `BOT_SKILLS`. */
  skill: (c: C, k: number, i: number) => number;
  keywords: (c: C, k: number) => readonly string[] | undefined;
  icons: (c: C, k: number) => readonly string[] | undefined;
  missionIndex: (c: C, k: number) => number | undefined;
}

const skillIndexOf = (name: string): number => {
  const i = SKILL_INDEX[name.toLowerCase()];
  if (i === undefined) throw new Error(`unknown skill ${name}`);
  return i;
};

/**
 * The shared trait predicate (#1868): `q` compiled once, its values lowercased, its skills resolved to their
 * index and its icon normalised, into a plain function that allocates nothing per call. The table view's
 * selectors and the dilemma tests of `families.ts` both match their traits with it. Throws on an unknown skill.
 */
export function traitTest<C>(q: TraitQuery, read: TraitAccess<C>): (c: C, k: number) => boolean {
  const affiliation = q.affiliation?.toLowerCase();
  const species = q.species?.toLowerCase();
  const skill = q.skill === undefined ? -1 : skillIndexOf(q.skill);
  const anySkill = q.anySkill?.map(skillIndexOf);
  const keyword = q.keyword?.toLowerCase();
  const icon = q.icon === undefined ? undefined : iconToken(q.icon);
  const at = q.at;
  const hasAnySkill = (c: C, k: number): boolean => {
    for (let n = 0; n < anySkill!.length; n++) if (read.skill(c, k, anySkill![n]) > 0) return true;
    return false;
  };
  return (c, k) =>
    (affiliation === undefined || read.affiliation(c, k) === affiliation) &&
    (species === undefined || !!read.species(c, k)?.includes(species)) &&
    (skill < 0 || read.skill(c, k, skill) > 0) &&
    (anySkill === undefined || hasAnySkill(c, k)) &&
    (keyword === undefined || !!read.keywords(c, k)?.includes(keyword)) &&
    (icon === undefined || !!read.icons(c, k)?.includes(icon)) &&
    (at === undefined || read.missionIndex(c, k) === at);
}

interface Traits {
  affiliation: string;
  species?: string[];
  skills?: number[];
  keywords?: string[];
  icons: string[];
  missionIndex?: number;
}

/** The table view's reading: the printed traits of the card itself. */
const PRINTED_TRAITS: TraitAccess<Traits> = {
  affiliation: (c) => c.affiliation,
  species: (c) => c.species,
  skill: (c, _k, i) => (c.skills ?? [])[i] ?? 0,
  keywords: (c) => c.keywords,
  icons: (c) => c.icons,
  missionIndex: (c) => c.missionIndex,
};

/** `q` compiled over the printed traits, once per selector call. */
const printedTraits = (q: TraitQuery): ((c: Traits) => boolean) => {
  const test = traitTest(q, PRINTED_TRAITS);
  return (c) => test(c, 0);
};

/** Whether a card of the view has the printed traits of `q` (#1836). */
export const cardHasTraits = (q: TraitQuery, c: ViewTableCard): boolean => printedTraits(q)(c);

export interface PersonnelQuery extends TraitQuery {
  /**
   * Required (#1875): `true` leaves the stopped personnel out, as the cost and play models count "you command"
   * (#1751); `false` keeps them, as the range, attribute and bot readers do.
   */
  unstopped: boolean;
  /** Aboard this ship: its crew only. A `CostFacts` source knows no crew, so it finds none. */
  aboard?: string;
  /** Any other test. */
  where?: (p: SourcePersonnel) => boolean;
}

export interface ShipQuery extends Omit<TraitQuery, 'species' | 'skill' | 'anySkill'> {
  where?: (s: SourceShip) => boolean;
}

export interface EventQuery {
  keyword?: string;
  where?: (e: SourceEvent) => boolean;
}

export interface MissionQuery {
  /** Keep the slots with no mission card; left out by default. */
  includeEmpty?: boolean;
  /** The slot of this index only. */
  index?: number;
  completed?: boolean;
  /** `true`: only headquarters; `false`: none. */
  headquarters?: boolean;
  /** The first letter of the `missiontype`: "p", "s" or "h". */
  type?: string;
  /** "a", "g", "d" or "q". */
  quadrant?: string;
  /** The whole title, `cardTitleOf` of the name in the case of the card data: "Bajor Gift of the Prophets". */
  title?: string;
  /**
   * A card title in any case, any version and any subtitle: "Bajor", "Ferenginar". "When you name a card, you do so
   * by card title only, not subtitle." (Glossary › naming cards, p. 18)
   */
  titled?: string;
  /** A printed span of this or more (#2599): Perilous Proposal's "a mission with span 4 or more". */
  minSpan?: number;
  where?: (m: SourceMission) => boolean;
}

export interface CoreQuery {
  /** The title, as `cardTitleOf` gives it in the case of the card data: "Energize". */
  title?: string;
}

/** The personnel and the equipment of a slot: its away team, then each crew of its ship row. */
const slotTableCards = (m: ViewMission): ViewTableCard[] => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)];

/** The personnel of every away team and crew that pass `q`, by slot; never the brig. */
export function personnel(view: TableView, q: PersonnelQuery): ViewTableCard[];
export function personnel(reader: TableReader, q: PersonnelQuery): SourcePersonnel[];
export function personnel(reader: TableReader, q: PersonnelQuery): SourcePersonnel[] {
  const passes = printedTraits(q);
  return sourceOf(reader)
    .personnelOf(q.unstopped, q.at)
    .filter((p) => (q.aboard === undefined || p.shipId === q.aboard) && passes(p) && (!q.where || q.where(p)));
}

/** The ships of every ship row that pass `q`, by slot. */
export function ships(view: TableView, q?: ShipQuery): ViewShip[];
export function ships(reader: TableReader, q?: ShipQuery): SourceShip[];
export function ships(reader: TableReader, q: ShipQuery = {}): SourceShip[] {
  const passes = printedTraits(q);
  return sourceOf(reader)
    .shipsOf()
    .filter((s) => passes(s) && (!q.where || q.where(s)));
}

/** The events the player commands that pass `q`: the core's, and those placed on mission cards and ships. */
export function events(view: TableView, q?: EventQuery): ViewEvent[];
export function events(reader: TableReader, q?: EventQuery): SourceEvent[];
export function events(reader: TableReader, q: EventQuery = {}): SourceEvent[] {
  return sourceOf(reader)
    .eventsOf()
    .filter((e) => (q.keyword === undefined || e.keywords.includes(q.keyword.toLowerCase())) && (!q.where || q.where(e)));
}

/** Whether a card title (`rowCardTitleOf`, lowercased) is the named title `name`, in any case (Glossary › naming cards, p. 18). */
const isTitled = (cardTitle: string, name: string): boolean => cardTitle === name.toLowerCase();

/** The card title of a view card, lowercased: its `cardTitle`, else read from its row. */
export const viewCardTitleOf = (c: ViewCard): string => c.cardTitle ?? rowCardTitleOf(c.row);

/** The card title of a mission slot, lowercased: its `cardTitle`, else its view card's, else `cardTitleOf` of its name. */
const missionCardTitleOf = (m: SourceMission | ViewMission): string => {
  if (m.cardTitle !== undefined) return m.cardTitle;
  const card = 'card' in m ? m.card : null;
  return card ? viewCardTitleOf(card) : cardTitleOf(m.name).toLowerCase();
};

/** The mission slots that pass `q`; the empty ones only with `includeEmpty`. */
export function missions(view: TableView, q?: MissionQuery): ViewMission[];
export function missions(reader: TableReader, q?: MissionQuery): SourceMission[];
export function missions(reader: TableReader, q: MissionQuery = {}): SourceMission[] {
  return sourceOf(reader)
    .missionsOf()
    .filter(
      (m) =>
        (q.includeEmpty || !m.empty) &&
        (q.index === undefined || m.index === q.index) &&
        (q.completed === undefined || m.completed === q.completed) &&
        (q.headquarters === undefined || (m.type === 'h') === q.headquarters) &&
        (q.type === undefined || m.type === q.type.toLowerCase()) &&
        (q.quadrant === undefined || m.quadrant === q.quadrant.toLowerCase()) &&
        (q.title === undefined || cardTitleOf(m.name) === q.title) &&
        (q.titled === undefined || isTitled(missionCardTitleOf(m), q.titled)) &&
        (q.minSpan === undefined || (m.span ?? 0) >= q.minSpan) &&
        (!q.where || q.where(m)),
    );
}

/** The mission slot of index `index`, empty or not, or undefined. */
export const missionAt = (reader: TableReader, index: number | undefined): SourceMission | undefined =>
  index === undefined ? undefined : missions(reader, { includeEmpty: true, index })[0];

/** The cards of the core that pass `q`, in core order: "copies in the core" of a title (#1876). */
export function core(reader: TableReader, q: CoreQuery = {}): SourceCoreCard[] {
  return sourceOf(reader)
    .coreOf()
    .filter((c) => q.title === undefined || c.title === q.title);
}

/**
 * Every card the player has in play (#1821, #1877): the cards placed on the mission cards, the away teams and
 * the crews with the cards placed on them, the ships with theirs, and the core with its. Never the hand, a pile,
 * the cards under a mission, the resolving zone, nor the brig: "You do not command a personnel in your brig" (Other
 * Important Rules › Brig and Captives, p. 14), and the owner is `ownerOf` (#2449). A card placed on a core card
 * from outside play (`notInPlay`, #1943) is left out: Rulebook v4, "In Play/Not In Play", p. 8, "Cards placed
 * directly from one of these locations on an event, dilemma or in a brig are not in play unless specifically
 * specified."
 */
export function inPlay(view: TableView): ViewCard[] {
  const withPlaced = (cards: ViewCard[]): ViewCard[] => cards.flatMap((c) => [c, ...c.placedOn.filter((p) => !p.notInPlay)]);
  return [
    ...view.missions.flatMap((m) => [
      ...m.placedOn,
      ...withPlaced(m.awayTeam),
      ...m.ships.flatMap((ship) => [ship, ...ship.placedOn, ...withPlaced(ship.crew)]),
    ]),
    ...withPlaced(view.core),
  ];
}

export interface KeywordCardQuery {
  /** A keyword, lowercased, matched as a whole word of the `keywords` field: "capture". */
  keyword: string;
  /** The lowercased type, "event"; any type when absent. */
  type?: string;
}

const fieldWords = (field: unknown): string[] =>
  text(field)
    .split(/[^a-z]+/)
    .filter(Boolean);

/**
 * The cards the player commands with a keyword (#1683, #1878): the core, then the cards placed on each mission
 * card and on each ship, of `q.type` when given. Any type, so not `events()`; never a card placed on a core card,
 * nor the brig. The keyword is a whole word of the field, as `hasWord` of the range models reads it.
 */
export function keywordCards(view: TableView, q: KeywordCardQuery): ViewCard[] {
  const word = q.keyword.toLowerCase();
  const placed = view.missions.flatMap((m) => [...m.placedOn, ...m.ships.flatMap((ship) => ship.placedOn)]);
  return [...view.core, ...placed].filter((c) => fieldWords(c.row?.keywords).includes(word) && (!q.type || c.type === q.type));
}

/** The number of different titles among `cards`, in any case: two copies of one title count once. */
export const distinctTitleCount = (cards: ViewCard[]): number => new Set(cards.map((c) => c.title.toLowerCase())).size;

/** The plays of the turn so far that pass `test`, oldest first (#1876). */
export const playsThisTurn = (reader: TableReader, test: (play: CostTurnPlay) => boolean = () => true): CostTurnPlay[] =>
  sourceOf(reader).playsOf().filter(test);

/** What a condition counts: one selector and its query. */
export type Selection =
  | ({ of: 'personnel' } & PersonnelQuery)
  | ({ of: 'ships' } & ShipQuery)
  | ({ of: 'events' } & EventQuery)
  | ({ of: 'missions' } & MissionQuery);

/** The entries `s` selects. */
export function select(reader: TableReader, s: Selection): (SourcePersonnel | SourceShip | SourceEvent | SourceMission)[] {
  switch (s.of) {
    case 'personnel':
      return personnel(reader, s);
    case 'ships':
      return ships(reader, s);
    case 'events':
      return events(reader, s);
    case 'missions':
      return missions(reader, s);
  }
}

/** How many entries `s` selects, or the selections of a list together. */
export const count = (reader: TableReader, s: Selection | Selection[]): number =>
  (Array.isArray(s) ? s : [s]).reduce((n, one) => n + select(reader, one).length, 0);

// The conditions.

/**
 * A test of the personnel who attempt a mission (#1907): at least `min` of them (of those with one of
 * `keywords`, when given, lowercased: "dabo girl"), and all of one affiliation when `oneAffiliation`.
 */
export interface AttemptingQuery {
  min?: number;
  /** The most personnel: Alpha 5 Approach's "five or less" (#1908). */
  max?: number;
  keywords?: string[];
  /**
   * The affiliation each counted personnel has, lowercased as the card data writes it, "borg" in "borg/federation" too
   * (#2856): Northwest Passage Resist Extradimensional Invasion's "When ten or more of your [Bor] personnel attempt".
   */
  affiliation?: string;
  oneAffiliation?: true;
}

/** An attempting personnel as the test reads it: its affiliation and its keywords, lowercased. */
export interface AttemptingPersonnel {
  affiliation: string;
  keywords: string[];
}

/**
 * The unstopped personnel of the view's attempt at the slot `index` (#2927): the away team at a planet mission with no
 * ship, the crew of the ship at a space mission. None when no attempt is under way there.
 */
export function attemptingPersonnelAt(view: TableView, index: number): ViewTableCard[] {
  if (view.attempt?.missionIndex !== index) return [];
  const mission = view.missions[index];
  const { shipId } = view.attempt;
  const cards =
    shipId === undefined
      ? mission?.type === 'p'
        ? mission.awayTeam
        : []
      : mission?.type === 's'
        ? (mission.ships.find((s) => s.id === shipId)?.crew ?? [])
        : [];
  return cards.filter((c) => c.type === 'personnel' && !c.stopped);
}

/** Whether the unstopped personnel `attempting` of an attempt pass `query`. */
export function attemptingHolds(attempting: readonly AttemptingPersonnel[], query: AttemptingQuery): boolean {
  const { keywords, affiliation } = query;
  const counted = attempting.filter(
    (p) =>
      (!keywords || p.keywords.some((k) => keywords.includes(k))) &&
      (affiliation === undefined || p.affiliation.split('/').some((a) => a.trim() === affiliation)),
  );
  if (query.min !== undefined && counted.length < query.min) return false;
  if (query.max !== undefined && counted.length > query.max) return false;
  return !query.oneAffiliation || differentAffiliations(attempting.map((p) => p.affiliation)) === 1;
}

/** A test of a card played this turn (#1907): "a [TOS] card", by an icon, lowercased. */
export interface PlayTest {
  icon?: string;
}

/** Whether the play `play` (its traits as the log keeps them) passes `test`. */
export const playPasses = (play: Pick<CostTurnPlay, 'icons'> | null | undefined, test: PlayTest): boolean =>
  !!play && (test.icon === undefined || (play.icons ?? []).includes(test.icon));

/** Where the played card stands: its slot, the ship it boards, and its own id, which no condition counts. */
export interface ConditionAt {
  missionIndex?: number;
  shipId?: string;
  id?: string;
}

/**
 * A condition of a card text. `text` gives its words as the log and the panel's condition line print them;
 * some read the table ("you command 3 Treachery personnel"), so it takes the view.
 */
export interface Condition {
  holds: (view: TableReader, at?: ConditionAt) => boolean;
  text: (view: TableReader, at?: ConditionAt) => string;
}

/** `text` replaces the default words of a condition. */
export interface ConditionOptions {
  text?: string;
}

/** A condition whose words are `options.text`, or else `words` of the view. */
const condition = (holds: Condition['holds'], words: Condition['text'], options: ConditionOptions): Condition => ({
  holds,
  text: (view, at) => options.text ?? words(view, at),
});

/**
 * "If you command <at least `min`> <what>" (`ifCommand` in `costModels/titles/commanded.ts`): "you command a
 * Borg", or with `min` above 1 the number commanded, "you command 3 [Fed] personnel".
 */
export function commands(selection: Selection | Selection[], what: string, options: ConditionOptions & { min?: number } = {}): Condition {
  const min = options.min ?? 1;
  return condition(
    (view) => count(view, selection) >= min,
    (view) => (min === 1 ? `you command ${what}` : `you command ${count(view, selection)} ${what}`),
    options,
  );
}

/**
 * "You must not command <what>" (#1916): holds while `selection` selects nothing. A negated condition has no default
 * words, so each card gives its own: "you must not command a headquarters mission".
 */
export function commandsNone(selection: Selection | Selection[], options: Required<ConditionOptions>): Condition {
  return condition(
    (view) => count(view, selection) === 0,
    () => options.text,
    options,
  );
}

/**
 * "If you do not command <an event>" of a card the player just played (#3111): holds while no event but the played one,
 * `at.id`, passes `q`. The played card already stands on the table when its text resolves, and "that game text may not
 * reference the characteristics of the played card" (Glossary › playing a card, p. 18).
 */
export function commandsNoOtherEvent(q: EventQuery, options: Required<ConditionOptions>): Condition {
  return condition(
    (reader, at) => events(reader, q).every((e) => e.id !== undefined && e.id === at?.id),
    () => options.text,
    options,
  );
}

/**
 * "While you have no cards in hand" (#2518, Lustful Distraction): holds while the view's hand is empty. A `CostFacts`
 * source has no hand and never holds it.
 */
export function noCardsInHand(options: ConditionOptions = {}): Condition {
  return condition(
    (reader) => !isSource(reader) && reader.hand.length === 0,
    () => 'you have no cards in hand',
    options,
  );
}

/**
 * "Your deck holds at least `min` cards" (#2645, Surprise Snag's "you must discard the top three cards of your deck"):
 * holds while the view's draw deck holds `min` cards or more. A `CostFacts` source has no draw deck and never holds it.
 */
export function drawDeckHolds(min: number, options: Required<ConditionOptions>): Condition {
  return condition(
    (reader) => !isSource(reader) && reader.drawDeck.length >= min,
    () => options.text,
    options,
  );
}

/**
 * "You have ten or more cards in your discard pile" (#2920, Mullibok Gnarled and Battered Old Tree): holds while the
 * view's discard pile holds `min` cards or more, less those removed from the game, which are not in it (Glossary ›
 * remove from the game, p. 19). A `CostFacts` source has no discard pile and never holds it.
 */
export function discardPileHolds(min: number, options: Required<ConditionOptions>): Condition {
  return condition(
    (reader) => !isSource(reader) && reader.discard.filter((c) => !c.removedFromGame).length >= min,
    () => options.text,
    options,
  );
}

/**
 * "You have <a card> in hand" (#2637, Ambitious Intellect's "discard a Genetically Enhanced personnel from hand"): holds
 * while a card of the view's hand passes `where`, or with `min` that many (#2604, Diversionary Tactics' "two [Fed]
 * cards"). A `CostFacts` source has no hand and never holds it.
 */
export function holdsInHand(where: (card: ViewPileCard) => boolean, options: Required<ConditionOptions> & { min?: number }): Condition {
  return condition(
    (reader) => !isSource(reader) && reader.hand.filter(where).length >= (options.min ?? 1),
    () => options.text,
    options,
  );
}

/**
 * "You have a captive" (#2642, Means of Control): holds while the view's brig holds a personnel. A captive is "an
 * opponent's personnel in your brig" (Other Important Rules › Brig and Captives, p. 13); the table does not know whose
 * card the brig holds, so any personnel there counts. An order's condition reads it from
 * `CostFacts.captives` (#2637).
 */
export function hasCaptive(options: ConditionOptions = {}): Condition {
  return condition(
    (reader) => sourceOf(reader).captivesOf() > 0,
    () => 'you have a captive',
    options,
  );
}

/**
 * "You must command {<name>}" (#1916, They're Still Coming Through!'s {To Rule in Hell}): a card of that card title,
 * any subtitle, in play (`inPlay`). "When you name a card, you do so by card title only, not subtitle." (Glossary ›
 * naming cards, p. 18) It reads a table view; a `CostFacts` source never holds it.
 */
export function commandsCardTitled(name: string, options: ConditionOptions = {}): Condition {
  return condition(
    (reader) => !isSource(reader) && inPlay(reader).some((c) => isTitled(viewCardTitleOf(c), name)),
    () => `you command {${name}}`,
    options,
  );
}

/**
 * "For each <what> you command (limit `limit`)" (`forEach` in `commanded.ts`): holds for one or more, "you
 * command 6 Borg (limit 5)".
 */
export function commandsEach(selection: Selection, what: string, options: ConditionOptions & { limit?: number } = {}): Condition {
  const limit = options.limit ?? Infinity;
  return condition(
    (view) => count(view, selection) > 0,
    (view) => {
      const n = count(view, selection);
      return `you command ${n} ${what}${Number.isFinite(limit) && n > limit ? ` (limit ${limit})` : ''}`;
    },
    options,
  );
}

/**
 * "Events you command" (#1749): at least `min` events of `keyword` (any event with none). The words of
 * `forEachEvent` and Gowron: "you command 1 Assault event", "you command 3 events".
 */
export function commandsEvents(options: ConditionOptions & { keyword?: string; what?: string; min?: number } = {}): Condition {
  const selection: Selection = { of: 'events', keyword: options.keyword };
  const min = options.min ?? 1;
  return condition(
    (view) => count(view, selection) >= min,
    (view) => {
      const n = count(view, selection);
      return `you command ${n} ${options.what ? `${options.what} ` : ''}${n === 1 ? 'event' : 'events'}`;
    },
    options,
  );
}

/**
 * "While you command a <keyword> card" (#1878: I.K.S. Chontay's Maneuver event, Morgan Bateson's Temporal event):
 * a card of `keywordCards`. It reads a table view; a `CostFacts` source holds no placed card, so it never holds there.
 */
export function commandsKeywordCard(q: KeywordCardQuery, options: ConditionOptions = {}): Condition {
  const n = (reader: TableReader) => (isSource(reader) ? 0 : keywordCards(reader, q).length);
  return condition(
    (reader) => n(reader) > 0,
    () => `you command a ${q.keyword}${q.type ? ` ${q.type}` : ''}`,
    options,
  );
}

const requirementWords = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

/** Whether the requirement text of `mission` names `skill` as a word, either side of an "or" (`missionRequires` of `completedMission.ts`). */
export const requiresSkill = (mission: Pick<SourceMission, 'requirements'>, skill: string): boolean =>
  requirementWords(mission.requirements).includes(skill.toLowerCase());

/**
 * The skills the requirements of `mission` name (#3073, Brathaw First Mate's "a skill required by this mission"), each
 * once, on either side of an "or", spelled as `SKILLS` spells them; none for an empty slot or a headquarters.
 */
export const skillsRequiredBy = (mission: Pick<SourceMission, 'requirements'> | undefined): string[] =>
  mission ? SKILLS.filter((s) => requiresSkill(mission, s)) : [];

/**
 * Whether the personnel `p` has a skill the mission he is at requires (#3053, Edward Jellico Brusque Martinet's "your
 * personnel present with a skill required by this mission"): a skill of his, gains counted, that the requirements of the
 * mission of his `missionIndex` name (`requiresSkill`). None for a personnel at no mission.
 */
export const hasSkillRequiredByItsMission = (reader: TableReader, p: SourcePersonnel): boolean => {
  const mission = sourceOf(reader)
    .missionsOf()
    .find((m) => m.index === p.missionIndex && !m.empty);
  return !!mission && p.skills.some((level, i) => level > 0 && requiresSkill(mission, BOT_SKILLS[i]));
};

/**
 * "A mission requiring <skill>": some mission of `query` names `skill`. `each: true` is "each of your
 * non-headquarters missions requires <skill>" (`playConditionOf`): every non-headquarters mission of `query`, an
 * empty slot no mission, and with no such mission it holds.
 */
export function missionRequires(skill: string, options: ConditionOptions & { each?: boolean; query?: MissionQuery } = {}): Condition {
  if (options.each) {
    return condition(
      (view) => missions(view, { ...options.query, headquarters: false }).every((m) => requiresSkill(m, skill)),
      () => `each of your non-headquarters missions requires ${skill}`,
      options,
    );
  }
  const query = options.query ?? {};
  return condition(
    (view) => missions(view, query).some((m) => requiresSkill(m, skill)),
    () => `a mission requires ${skill}`,
    options,
  );
}

/**
 * "If you have completed <at least `min`, at most `max`> missions of `query`". No reader prints it yet, so its
 * default words are new: "you completed 2 missions".
 */
export function completedMissions(options: ConditionOptions & { min?: number; max?: number; query?: MissionQuery } = {}): Condition {
  const n = (view: TableReader) => missions(view, { ...options.query, completed: true }).length;
  const min = options.min ?? 1;
  const max = options.max ?? Infinity;
  return condition(
    (view) => n(view) >= min && n(view) <= max,
    (view) => `you completed ${n(view)} ${n(view) === 1 ? 'mission' : 'missions'}`,
    options,
  );
}

/**
 * "The first mission you completed this game was a space mission" (#2977): `firstCompletedMissionType` of a table view
 * is `type` ("s"). A source that is no view knows no completions, so it never holds there.
 */
export function firstCompletedMissionWas(type: 'p' | 's', options: ConditionOptions = {}): Condition {
  return condition(
    (reader) => !isSource(reader) && firstCompletedMissionType(reader) === type,
    () => `the first mission you completed this game was a ${type === 's' ? 'space' : 'planet'} mission`,
    options,
  );
}

/**
 * "You completed <name> (requires <skill>)" (`ifCompletedRequiring` of `completedMission.ts`): a completed
 * mission requires one of `skills`. Its words name the first such mission and skill.
 */
export function completedMissionRequiring(skills: string[], options: ConditionOptions = {}): Condition {
  const first = (view: TableReader): [SourceMission, string] | null => {
    for (const m of missions(view, { completed: true })) {
      const skill = skills.find((s) => requiresSkill(m, s));
      if (skill) return [m, skill];
    }
    return null;
  };
  return condition(
    (view) => first(view) !== null,
    (view) => {
      const hit = first(view);
      return hit ? `you completed ${hit[0].name} (requires ${hit[1]})` : `you completed a mission requiring ${skills.join(' or ')}`;
    },
    options,
  );
}

/** `what` of a count: a fixed phrase, or the words of `n`, "2 Remans". */
type Counted = string | ((n: number) => string);
const phraseOf = (what: Counted, n: number): string => (typeof what === 'string' ? what : what(n));

/** The personnel of `q` at the played card's slot, less the card itself; none with no slot. */
const here = (view: TableReader, q: PersonnelQuery, at: ConditionAt | undefined): SourcePersonnel[] =>
  at?.missionIndex === undefined ? [] : personnel(view, { ...q, at: at.missionIndex }).filter((p) => p.id !== at.id);

/** The crew of `q` aboard the played card's ship, less the card itself; none with no ship. */
const aboard = (view: TableReader, q: PersonnelQuery, at: ConditionAt | undefined): SourcePersonnel[] =>
  at?.shipId === undefined ? [] : personnel(view, { ...q, aboard: at.shipId }).filter((p) => p.id !== at.id);

/**
 * "<what> at this mission": a personnel of `q` at the played card's slot, the card itself left out
 * (`forEachHere` of `ownCostPlace.ts`, `otherSpeciesHere`). "a Gul or Legate at this mission", "2 Remans at this
 * mission", "your non-Cardassian is at this mission".
 */
export function atThisMission(q: PersonnelQuery, what: Counted, options: ConditionOptions = {}): Condition {
  return condition(
    (view, at) => here(view, q, at).length > 0,
    (view, at) => `${phraseOf(what, here(view, q, at).length)} at this mission`,
    options,
  );
}

/**
 * "When you play this personnel aboard your ship" (#2878, Leonardo da Vinci Renaissance Man): the played card joined the
 * crew of a ship (`ConditionAt.shipId`), not an away team at a mission or a headquarters. Every ship of the solo table is
 * the player's.
 */
export function playedAboardShip(options: ConditionOptions = {}): Condition {
  return condition(
    (_view, at) => at?.shipId !== undefined,
    () => 'played aboard your ship',
    options,
  );
}

/** "<what> aboard this ship": a personnel of `q` in the crew of the played card's ship, the card itself left out. */
export function aboardThisShip(q: PersonnelQuery, what: Counted, options: ConditionOptions = {}): Condition {
  return condition(
    (view, at) => aboard(view, q, at).length > 0,
    (view, at) => `${phraseOf(what, aboard(view, q, at).length)} aboard this ship`,
    options,
  );
}

/**
 * "The first <what> … each turn" (#1876): no card played earlier this turn passes `test`, whatever it cost.
 * "first Android this turn".
 */
export function firstThisTurn(test: (play: CostTurnPlay) => boolean, what: string, options: ConditionOptions = {}): Condition {
  return condition(
    (view) => playsThisTurn(view, test).length === 0,
    () => `first ${what} this turn`,
    options,
  );
}

/**
 * "If you played two or more [Maq] personnel this turn" (#2190, Learning Curve): at least `min` plays of the turn so far
 * pass `test`.
 */
export function playedThisTurn(
  test: (play: CostTurnPlay) => boolean,
  min: number,
  what: string,
  options: ConditionOptions = {},
): Condition {
  return condition(
    (view) => playsThisTurn(view, test).length >= min,
    () => `you played ${what} this turn`,
    options,
  );
}

/**
 * The total of `quantity` of the timed changes the card `sourceId` made to itself (#2799): the changes of its abilities
 * that last until the end of the turn or of the attempt, on the view's `timed`. Tugat's "make him attributes +1 until the
 * end of the turn (limit +4)" reads it for its limit. 0 with none.
 */
export const ownTimedChangeTotal = (view: TableView, sourceId: string | undefined, quantity: AmountQuantity): number =>
  sourceId === undefined
    ? 0
    : (view.timed ?? [])
        .filter((t) => t.sourceId === sourceId && t.targetId === sourceId)
        .reduce((n, t) => n + (t.changes[quantity] ?? 0), 0);

/**
 * A text the card `at.id` gained for a time (#2913, James T. Kirk Experienced Commander's "he gains "… may be excluded
 * from random selections" until the end of this turn"): a `TimedChange` of the view with `mayExcludeFromRandomSelections`
 * on that card. It never holds on a source that is no table view, which knows no timed changes.
 */
export function mayExcludeFromRandomSelections(options: ConditionOptions = {}): Condition {
  return condition(
    (reader, at) =>
      !isSource(reader) && !!at?.id && (reader.timed ?? []).some((t) => t.targetId === at.id && t.mayExcludeFromRandomSelections === true),
    () => 'he gained this text this turn',
    options,
  );
}

/**
 * "If you have spent all your counters this turn" (#2874, Nanu Ari): no counter of the turn's limit is left, or the turn
 * is over it. It never holds on a source that knows no counters.
 */
export function allCountersSpent(options: ConditionOptions = {}): Condition {
  return condition(
    (reader) => {
      const left = sourceOf(reader).countersLeftOf();
      return left !== undefined && left <= 0;
    },
    () => 'you have spent all your counters this turn',
    options,
  );
}

/**
 * "If you have at least 5 points" (#2190, A Sight for Sore Eyes): the player's score is `min` or more, on a table view
 * or a `CostFacts` source (#2638, Kevin Uxbridge's play requirement, shown as its order's condition; #2457, Pemberton's).
 * It never holds on a source that knows no score.
 */
export function scoreAtLeast(min: number, options: ConditionOptions = {}): Condition {
  return condition(
    (reader) => {
      const score = sourceOf(reader).scoreOf();
      return score !== undefined && score >= min;
    },
    () => `you have at least ${min} points`,
    options,
  );
}

/**
 * "If you command a staffed ship at that mission with its Commander aboard" (#1903, Mission Accomplished): a ship
 * on the ship row of the slot `at.missionIndex` whose crew holds a personnel, as the bot reads "staffed"
 * (`shipsAtMission`), and its Commander (`isCommanderOf`). It reads a table view; a `CostFacts` source knows no
 * crew, so it never holds there.
 */
export function shipWithCommanderAt(options: ConditionOptions = {}): Condition {
  const found = (reader: TableReader, at: ConditionAt | undefined): boolean => {
    if (isSource(reader) || at?.missionIndex === undefined) return false;
    return (reader.missions[at.missionIndex]?.ships ?? []).some(hasCommanderAboard);
  };
  return condition(found, () => 'you command a staffed ship at that mission with its Commander aboard', options);
}

/**
 * "You command a ship with your Engineer personnel aboard" (#2624, Quantum Slipstream Drive's play requirement): a ship
 * on any of the player's ship rows with a personnel of its crew, stopped or not, that passes `q`; with `commander`
 * (Full Throttle's "your ship with its corresponding Commander aboard") one that is its Commander (`isCommanderOf`).
 * A `CostFacts` source reads the crew from its missions' personnel (`CommandedTraits.shipId`). With `shipTitled`
 * (#2618, Left with No Choice's "your non-[Voy] personnel aboard your {U.S.S. Equinox}"), only a ship of that card title.
 */
export function shipWithAboard(
  q: Omit<PersonnelQuery, 'unstopped' | 'aboard'> & { commander?: true; shipTitled?: string },
  what: string,
  options: ConditionOptions = {},
): Condition {
  const found = (reader: TableReader): boolean =>
    sourceOf(reader)
      .shipsOf()
      .some((ship) => {
        const title = ship.cardTitle ?? cardTitleOf(ship.title).toLowerCase();
        if (q.shipTitled !== undefined && title !== q.shipTitled.toLowerCase()) return false;
        const commands = (p: SourcePersonnel) => isCommanderOf((p.keywords ?? []).join('. '), title);
        const where = q.commander ? (p: SourcePersonnel) => commands(p) && (!q.where || q.where(p)) : q.where;
        return personnel(reader, { ...q, unstopped: false, aboard: ship.id, ...(where ? { where } : {}) }).length > 0;
      });
  return condition(found, () => `you command ${what}`, options);
}

/**
 * "You must command a staffed ship that has been on {Engage Cloak} since the start of your turn" (#2738, Silent
 * Strike's play requirement): a staffed ship placed before this turn (`earlierStaffedShips`) on a core card of the
 * title `title`, which has no subtitle ("When you name a card, you do so by card title only", Glossary › naming cards,
 * p. 18), on a table view or a `CostFacts` source.
 */
export function staffedShipOnCoreCard(title: string, options: ConditionOptions = {}): Condition {
  const found = (reader: TableReader): boolean =>
    sourceOf(reader)
      .coreOf()
      .some((c) => c.title.toLowerCase() === title.toLowerCase() && (c.earlierStaffedShips ?? 0) > 0);
  return condition(found, () => `you command a staffed ship that has been on ${title} since the start of your turn`, options);
}

/**
 * "Discard a card from beneath your {Ferenginar}" as a play requirement (#2624, Opportunity Seized): a card of the
 * player's own beneath the player's mission of the card title `title`. It reads a table view; a `CostFacts` source
 * knows no mission pile, so it never holds there.
 */
export function ownCardBeneath(title: string, options: ConditionOptions = {}): Condition {
  return condition(
    (reader) =>
      !isSource(reader) && reader.missions.some((m) => m.cardTitle === title.toLowerCase() && m.underMission.some((c) => !c.notOwned)),
    () => `you have a card beneath your ${title}`,
    options,
  );
}

/**
 * Whether a ship's crew holds its Commander (`isCommanderOf`, #2561): Running a Tight Ship's "a ship with its Commander
 * aboard", and `shipWithCommanderAt`'s.
 */
export const hasCommanderAboard = (ship: ViewShip): boolean =>
  ship.crew.some((c) => c.type === 'personnel' && isCommanderOf(String(c.row?.keywords ?? ''), viewCardTitleOf(ship)));

/**
 * "If your staffed [Maq] ship is at this mission" (#2150, Soltok IV): a ship with the icon `icon` ("maq") on the ship
 * row of the slot `at.missionIndex` whose crew holds a personnel, "staffed" as `shipWithCommanderAt` reads it. With
 * `icon` null (#2914), any ship: "if your staffed ship is at this mission" (John Harriman Captain of the Enterprise). A
 * ship of an affiliation is `{ affiliation: 'federation' }` (#3021), as an affiliation is no icon (#2739): "your staffed
 * [Fed] ship" (Benjamin Maxwell Misguided Maverick). A stopped ship is none: "you cannot use stopped cards to satisfy a
 * command requirement" (Glossary › stopped, pp. 19–20).
 */
export function staffedShipAtThisMission(
  icon: string | { affiliation: string } | null,
  what: string,
  options: ConditionOptions = {},
): Condition {
  const passes = (row: ViewShip['row']): boolean => {
    if (icon === null) return true;
    if (typeof icon === 'string')
      return String(row?.icons ?? '')
        .toLowerCase()
        .includes(`[${icon}]`);
    return String(row?.affiliation ?? '')
      .toLowerCase()
      .split('/')
      .some((a) => a.trim() === icon.affiliation);
  };
  const found = (reader: TableReader, at: ConditionAt | undefined): boolean => {
    if (isSource(reader) || at?.missionIndex === undefined) return false;
    return (reader.missions[at.missionIndex]?.ships ?? []).some(
      (ship) => !ship.stopped && passes(ship.row) && ship.crew.some((c) => c.type === 'personnel'),
    );
  };
  return condition(found, () => `your staffed ${what === '' ? '' : `${what} `}ship is at this mission`, options);
}

/** The mission slot of the condition's own slot, `at.missionIndex`, with a mission card in it. */
const thisMission = (reader: TableReader, at: ConditionAt | undefined): SourceMission | undefined => {
  const m = missionAt(reader, at?.missionIndex);
  return m && !m.empty ? m : undefined;
};

/**
 * "This mission shows its front" (#2149): the mission card of the slot `at.missionIndex` is not flipped. A double-sided
 * mission's clauses before the " - " of its game text are its front's (Ceti Alpha V Forge Settlement). It reads the
 * slot, not a title.
 */
export function thisMissionShowsFront(options: ConditionOptions = {}): Condition {
  const holds = (reader: TableReader, at: ConditionAt | undefined): boolean => {
    const m = thisMission(reader, at);
    return !!m && !m.flipped;
  };
  return condition(holds, () => 'this mission shows its front', options);
}

/** "This mission shows its back" (#2149): the mission card of the slot `at.missionIndex` is flipped. */
export function thisMissionShowsBack(options: ConditionOptions = {}): Condition {
  return condition(
    (reader, at) => thisMission(reader, at)?.flipped === true,
    () => 'this mission shows its back',
    options,
  );
}

// The facts of this turn of a table view (#2189); a `CostFacts` source holds none.
const thisTurnOf = (reader: TableReader): TurnMissionFacts | undefined => (isSource(reader) ? undefined : reader.thisTurn);

/**
 * "If your personnel attempted this mission this turn" (#2189, Meridian): the slot `at.missionIndex` was attempted in
 * the current turn, as the log records it (`TableView.thisTurn`).
 */
export function attemptedThisMissionThisTurn(options: ConditionOptions = {}): Condition {
  return condition(
    (reader, at) => at?.missionIndex !== undefined && !!thisTurnOf(reader)?.attempted.includes(at.missionIndex),
    () => 'your personnel attempted this mission this turn',
    options,
  );
}

/** "If this mission has not flipped this turn" (#2189, Meridian): the mission card of `at.missionIndex` did not turn over this turn. */
export function thisMissionNotFlippedThisTurn(options: ConditionOptions = {}): Condition {
  return condition(
    (reader, at) => at?.missionIndex !== undefined && !thisTurnOf(reader)?.flipped.includes(at.missionIndex),
    () => 'this mission has not flipped this turn',
    options,
  );
}

/**
 * "He is at a headquarters mission" (#2189, Tosk Noble Prey): the slot `at.missionIndex`, where a `table` source
 * stands, aboard a ship or in an away team, holds a headquarters mission.
 */
export function atHeadquartersMission(options: ConditionOptions = {}): Condition {
  return condition(
    (reader, at) => missionAt(reader, at?.missionIndex)?.type === 'h',
    () => 'he is at a headquarters mission',
    options,
  );
}

/** Every condition holds (#2189): a face of a mission and its clause's own "if". The words join theirs with "and". */
export function allConditions(...conditions: Condition[]): Condition {
  return {
    holds: (reader, at) => conditions.every((c) => c.holds(reader, at)),
    text: (reader, at) => conditions.map((c) => c.text(reader, at)).join(' and '),
  };
}

/**
 * One of the conditions holds (#3276): Singular Purpose's "you must command three [Car] personnel or six Holograms". The
 * words join theirs with "or".
 */
export function anyCondition(...conditions: Condition[]): Condition {
  return {
    holds: (reader, at) => conditions.some((c) => c.holds(reader, at)),
    text: (reader, at) => conditions.map((c) => c.text(reader, at)).join(' or '),
  };
}

/** "This mission is complete" (#2149): the mission of the slot `at.missionIndex` is completed. */
export function thisMissionComplete(options: ConditionOptions = {}): Condition {
  return condition(
    (reader, at) => thisMission(reader, at)?.completed === true,
    () => 'this mission is complete',
    options,
  );
}

/**
 * "If each of your other missions is a non-headquarters [DQ] mission" (#2175, Plasma Storm Depths): every mission card
 * of a slot other than `at.missionIndex` is no headquarters and is in the quadrant `quadrant` ("d"). Empty slots are
 * no missions.
 */
export function eachOtherMissionNonHeadquartersIn(quadrant: string, what: string, options: ConditionOptions = {}): Condition {
  const holds = (reader: TableReader, at: ConditionAt | undefined): boolean =>
    at?.missionIndex !== undefined &&
    missions(reader).every((m) => m.index === at.missionIndex || (m.type !== 'h' && m.quadrant === quadrant));
  return condition(holds, () => `each of your other missions is a non-headquarters ${what} mission`, options);
}

/**
 * "Unless its owner has completed each other non-headquarters mission he or she commands" (#2481, Biogenic Weapon):
 * every mission card of a slot other than `at.missionIndex` is a headquarters or is completed. Empty slots are no
 * missions.
 */
export function eachOtherNonHeadquartersMissionCompleted(options: ConditionOptions = {}): Condition {
  const holds = (reader: TableReader, at: ConditionAt | undefined): boolean =>
    at?.missionIndex !== undefined && missions(reader).every((m) => m.index === at.missionIndex || m.type === 'h' || m.completed);
  return condition(holds, () => 'you have completed each other non-headquarters mission you command', options);
}

/**
 * "If any opponent has had a turn" (#2149), the one place a card reads the turn order. "Determine randomly who goes
 * first. … Make sure to remember who takes the first turn, as it may be important later in the game." (Setting Up the
 * Game, p. 6) The solo table has no opponent and its player always takes turn 1, so no opponent has had a turn before
 * the player's first, and the condition never holds.
 */
export const anyOpponentHasHadTurn: Condition = condition(
  () => false,
  () => 'an opponent has had a turn',
  {},
);
