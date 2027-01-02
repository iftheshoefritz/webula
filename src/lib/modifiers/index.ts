// The static modifiers (#1887, part 1 of #1864): the card texts that change a quantity of the table while their
// card is in play, "is attributes +1", "is Range +2", "do not add 2 to the span total", each one row of plain data:
// its source (the card's title and the place it must stand), its target (relative to the source), the quantities
// it changes and how, a condition, and a scope. One evaluator per quantity reads the rows over a `TableView`, in
// the order of the readers before them: for attributes and Range, the sum, then a floor at 0; for span, the
// waiver, the reductions, the floor, then the set values. It imports no React and nothing of the practice table
// (#1298); `attributeModels.ts` and `shipRange.ts` keep the public readers and build the view once. The rows are in
// the card definitions of `src/lib/cards/` (#2000).

import { indexOf } from '../cards';
import {
  attemptedMissionOf,
  gainHoldsAt,
  keywordChangeHolds,
  partnersMeet,
  passesPartnerTest,
  personnelGainOf,
  tableConditionHolds,
  withKeywordChanges,
  type AttemptedMission,
  type BotTableFacts,
  type KeywordChange,
  type SelfGain,
} from '../dilemmaBot/gains';
import { partnerTraitsOf } from '../dilemmaBot/simulator';
import { botTableFactsOfView } from '../dilemmaBot/tableFacts';
import { rowCardTitleOf } from '../cardTitle';
import { isCommanderOf } from '../commander';
import type { TableView, ViewCard, ViewMission, ViewShip, ViewTableCard } from '../tableView';
import { attemptingPersonnelAt, cardHasTraits, missions, personnel, regionsOf } from '../tableView';
import { countedAmount, PERMISSION_QUANTITIES, type FacedSelection } from './model';
import type {
  AmountContext,
  AmountQuantity,
  CountedChange,
  Delta,
  BeneathRules,
  HeadquartersPlacement,
  IconChange,
  ModifierCard,
  ModifierRow,
  PermissionQuantity,
  PersonnelQuantity,
  Quantity,
  SkillsKept,
  SourcePlace,
  StaffingChange,
  TargetRelation,
  TimedChange,
} from './model';
import { hasWord, isEquipment, isPersonnel, printedOf, rowTitleKey } from './words';

export * from './model';

const AMOUNT_PLACES: Record<
  | 'attributes'
  | 'range'
  | 'span'
  | 'cost'
  | 'counterLimit'
  | 'skills'
  | 'selfGain'
  | 'skillLoss'
  | 'keywords'
  | 'icons'
  | 'staffedByTitle'
  | 'staffing'
  | 'commandsShipAboard'
  | 'hqEngagement'
  | 'regions'
  | 'consume'
  | 'hqPlacement'
  | 'beneath'
  | 'points'
  | 'requirementAttributes'
  | 'byDilemmas'
  | 'facedSelection'
  | 'asIfInCombat'
  | PermissionQuantity,
  [SourcePlace, TargetRelation][]
> = {
  attributes: [
    ['self', 'self'],
    ['group', 'group'],
    ['shipRow', 'crew'],
    ['shipRow', 'any'],
    ['aboard', 'itsShip'],
    ['placedOnShip', 'itsShip'],
    ['commanded', 'shipsOnRows'],
    // A personnel's change of another personnel the player commands, wherever it is (#3054, Marouk Placing Orders' kept pick).
    ['commanded', 'commanded'],
    ['missionCard', 'any'],
    ['mission', 'any'],
    ['core', 'any'],
  ],
  range: [
    ['self', 'self'],
    ['aboard', 'itsShip'],
    ['placedOnShip', 'itsShip'],
    ['missionCard', 'any'],
    ['commanded', 'shipsOnRows'],
    ['core', 'shipsOnRows'],
  ],
  // The span rows (#2154): the two missions of a move, its ship, a personnel aboard it, a mission card of the
  // player's slots, and the core.
  span: [
    ['moveMission', 'move'],
    ['moveShip', 'move'],
    ['aboard', 'move'],
    ['mission', 'move'],
    ['core', 'move'],
  ],
  // The cost rows (#1888), read by the readers of `src/lib/costModels/registry.ts`: the card's own play, the core,
  // a mission of the player's slots and an unstopped personnel of the player's price a play.
  cost: [
    ['played', 'play'],
    ['core', 'play'],
    ['mission', 'play'],
    ['unstopped', 'play'],
  ],
  counterLimit: [
    ['core', 'turnLimit'],
    ['unstopped', 'turnLimit'],
  ],
  // The permissions (#1915), each read by the check of its action: the played card's own requirement and place, a
  // ship whose crew cannot attempt, a core card that limits every attempt, an event placed on a mission card that
  // forbids its attempt (#2481), and a core card that forbids a draw.
  play: [['played', 'play']],
  playPlace: [['played', 'play']],
  attempt: [
    ['shipRow', 'crew'],
    ['core', 'attempting'],
    ['missionCard', 'attempting'],
  ],
  spendToDraw: [['core', 'turnLimit']],
  // The skill gains (#1836), read by `skillsGainedOf`: an equipment or a personnel of a group gives its group ("your
  // personnel present"), a ship its crew ("aboard this ship"), a core event every personnel, and a personnel every
  // personnel at its mission (#2837, "While a Gatherer is at this mission"), and a personnel any personnel the player
  // commands, wherever it is (#3054).
  skills: [
    ['group', 'group'],
    ['shipRow', 'crew'],
    ['core', 'any'],
    ['commanded', 'atMission'],
    ['commanded', 'commanded'],
  ],
  // A personnel's gains and loss of its own (#2109), read by the dilemma bot's `personnelGainsOf` and
  // `personnelLossOf`, and the gains the table shows by `attributeOf` and `skillsGainedOf` (`selfGainsOn`, #2110). A
  // core event's gain to each attempting personnel (#2565, `coreAttemptGainsOf`), a ship's gain to its crew (#2967,
  // `shipCrewGainsOf`), a personnel's gain to the others present (#2966, `SelfGain.to`), an equipment's to the personnel
  // present (#2972, `presentEquipmentGainsOf`) and a personnel's to each it commands (#2972, `commandedGainsOf`) are read
  // by the bot only.
  selfGain: [
    ['self', 'self'],
    ['core', 'attempting'],
    ['shipRow', 'crew'],
    ['unstopped', 'group'],
    ['group', 'group'],
    ['commanded', 'commanded'],
  ],
  skillLoss: [['self', 'self']],
  // The keyword changes (#2111), read by `keywordChangesOn` and `keywordChangesInForce`: a ship of a ship row changes
  // every personnel the player commands, and a personnel (#2837) every personnel at its mission or
  // its own (#2838).
  keywords: [
    ['shipRow', 'commanded'],
    ['commanded', 'atMission'],
    ['self', 'self'],
  ],
  // The icon changes (#2570), read by `iconChangesOfCore` while the table view is built: a core card changes every
  // personnel the player commands; and by `iconChangesOfShip` (#2840): a ship changes the personnel of its crew.
  icons: [
    ['core', 'commanded'],
    ['shipRow', 'crew'],
  ],
  // What staffs a ship whatever its requirements (#2840), read by `staffedByTitleOf`: the ship itself.
  staffedByTitle: [['self', 'self']],
  // The changes of a ship's staffing requirements (#3271), read by `staffingChangesOf` while the table view is built: an
  // unstopped personnel changes the ship it is aboard, and a core card each ship of the player's.
  staffing: [
    ['aboard', 'itsShip'],
    ['core', 'shipsOnRows'],
  ],
  // What makes a personnel the Commander of the ship it is aboard (#3091), read by `rowAboard`: the personnel itself.
  commandsShipAboard: [['self', 'self']],
  // A ship's begin of an engagement at a headquarters mission (#3068), read by `engagesAtHeadquartersOf`: the ship itself.
  hqEngagement: [['self', 'self']],
  // The Regions a mission gains (#2571), read by `regionsGainedOf` where the mission's row in play is built: an event
  // placed on that mission card.
  regions: [['missionCard', 'itsMission']],
  // The Consume count of a dilemma revealed at a mission (#2485), read by `consumeChangeAt`: an event placed on that
  // mission card.
  consume: [['missionCard', 'any']],
  // A replacement of the destination "your headquarters mission" (#2487), read by `headquartersPlacementsOf`: an event
  // placed on a mission card, Finding Our Way on Caretaker's Array; and (#2863), read by
  // `headquartersPlacementMissionsOf`, a mission card of the player's slots for itself, Caretaker's Array's "here", an
  // event placed on a mission card for that mission (#2959, To Rule in Hell), and the placed card for itself (#2959,
  // U.S.S. Relativity's "this ship").
  hqPlacement: [
    ['missionCard', 'any'],
    ['mission', 'self'],
    ['self', 'self'],
  ],
  // The rules of the cards beneath a mission (#2863), read by `beneathRulesOf` wherever a card goes beneath it: the
  // mission card itself.
  beneath: [['mission', 'self']],
  // The points of a mission (#2926), read by `pointsChangeOf` where the table view builds its missions: a mission card
  // of the player's slots for itself, or for each of the player's missions.
  points: [
    ['mission', 'self'],
    ['mission', 'any'],
  ],
  // The reduction of a mission's attribute requirements (#2928), read by `requirementAttributesReductionOf`: a mission
  // card of the player's slots for itself.
  requirementAttributes: [['mission', 'self']],
  // A personnel's standing protection of its own from dilemmas (#2920), read by `cannotBeStoppedByDilemmasOf` and
  // `cannotBeKilledByDilemmasOf`.
  byDilemmas: [['self', 'self']],
  // A personnel's change of the selections of a dilemma it faces (#2827), read by `facedSelectionsOf`.
  facedSelection: [['self', 'self']],
  // The personnel that count as in combat for the cards of a keyword (#3272), read by `asIfInCombatOf` while the table
  // view is built: an unstopped personnel for itself and the others of its group.
  asIfInCombat: [['unstopped', 'group']],
  // A personnel's immunity to a stop of its own (#2167), read by the dilemma bot's `cannotBeStoppedOf`, and an
  // unstopped personnel's grant of it to each attempting personnel the player commands but does not own (#2462),
  // read by `grantsStopImmunityOf`.
  stop: [
    ['self', 'self'],
    ['unstopped', 'notOwned'],
  ],
  // A core card's guard of its own command (#2448), read by `mayLoseCommandTo` of `playRules.ts`.
  loseCommand: [['core', 'self']],
  // A core card's play of the cards placed on it as if they were in hand (#2517), and a card's play of itself from on a
  // core card (#2518), read by `asIfInHandOf` of `playFrom.ts`.
  playFrom: [
    ['core', 'placedOn'],
    ['placedOnCore', 'self'],
  ],
  // A card placed on a ship that forbids the ship's move to a different mission (#3283), read by `ruleWarningsOf` of
  // `playRules.ts`.
  move: [['placedOnShip', 'itsShip']],
};

const isPermission = (q: Quantity): q is PermissionQuantity => (PERMISSION_QUANTITIES as readonly Quantity[]).includes(q);

const familyOf = (q: Quantity): keyof typeof AMOUNT_PLACES =>
  isPermission(q)
    ? q
    : q === 'range'
      ? 'range'
      : q === 'span' || q === 'quadrantWaiver'
        ? 'span'
        : q === 'cost' ||
            q === 'counterLimit' ||
            q === 'skills' ||
            q === 'selfGain' ||
            q === 'skillLoss' ||
            q === 'keywords' ||
            q === 'icons' ||
            q === 'staffedByTitle' ||
            q === 'staffing' ||
            q === 'commandsShipAboard' ||
            q === 'hqEngagement' ||
            q === 'regions' ||
            q === 'consume' ||
            q === 'hqPlacement' ||
            q === 'beneath' ||
            q === 'points' ||
            q === 'requirementAttributes' ||
            q === 'byDilemmas' ||
            q === 'facedSelection' ||
            q === 'asIfInCombat'
          ? q
          : 'attributes';

/**
 * Every row, by title: the amounts, the span, and the permissions (#1916), each in the `defineCard` block of its card
 * (#2000), with its builders in `builders.ts`. No reader depends on the order across titles: the amounts are summed
 * and then floored, a permission is read on the play of its own card (`forbiddenBy`), `modifierTitles` builds a map, and `spanOf` applies the set values of the core in core order, then the
 * rows of each card in row order, before the reductions. Within a title the rows keep their order.
 */
export const MODIFIER_ROWS: readonly ModifierRow[] = indexOf('modifier');

// Why a cost row's scope or its once-per-title does not fit what its evaluator reads (#1888), or null: a
// `nextPlay` row is a discount the card's own play leaves, every other cost row a change while its card stands, and
// the readers of the missions and the personnel ask each title once.
function costRowError(r: ModifierRow): string | null {
  const cost = r.changes.cost;
  if (r.scope === 'nextPlay') {
    if (typeof cost !== 'object' || r.source !== 'played' || Object.keys(r.changes).length !== 1)
      return 'a next play is a discount of its own play alone';
  } else if (cost !== undefined && typeof cost !== 'function') return 'a discount of the next play needs the scope nextPlay';
  if (cost !== undefined && (r.source === 'mission' || r.source === 'unstopped') && !r.eachTitleOnce)
    return `a cost of ${r.source} counts each title once`;
  return null;
}

/**
 * The rows by title, lowercased. It throws for a row whose source and target no evaluator (or, for a permission, no
 * check) of one of its quantities reads, for a permission that neither allows nor forbids, for a span row with a condition, for a cost row whose scope its evaluator does not read, and for two rows
 * of one title that change one quantity from one place.
 */
export function rowsByTitle(rows: readonly ModifierRow[]): ReadonlyMap<string, readonly ModifierRow[]> {
  const map = new Map<string, ModifierRow[]>();
  for (const r of rows) {
    const key = r.title.toLowerCase();
    const titled = map.get(key) ?? [];
    const quantities = Object.keys(r.changes) as Quantity[];
    if (r.condition && quantities.some((q) => familyOf(q) === 'span'))
      throw new Error(`"${r.title}" changes the span with a condition, which \`spanOf\` does not read`);
    // The icons are applied while the view is built, so a condition would read the view it is building (#2570).
    if (r.condition && quantities.includes('icons'))
      throw new Error(`"${r.title}" changes icons with a condition, which the table view cannot read while it builds`);
    // So is whether a ship is staffed (#3271).
    if (r.condition && quantities.includes('staffing'))
      throw new Error(`"${r.title}" changes staffing requirements with a condition, which the table view cannot read while it builds`);
    // A mission's Regions are read from its instance alone, with no view (#2571).
    if (r.condition && quantities.includes('regions'))
      throw new Error(`"${r.title}" gives a Region with a condition, which the mission's row in play cannot read`);
    const costError = costRowError(r);
    if (costError) throw new Error(`"${r.title}": ${costError}`);
    for (const q of quantities) {
      if (isPermission(q) && r.changes[q] !== 'allow' && r.changes[q] !== 'forbid')
        throw new Error(`"${r.title}" changes ${q}, a permission, with neither allow nor forbid`);
      if (!AMOUNT_PLACES[familyOf(q)].some(([s, t]) => s === r.source && t === r.target)) {
        throw new Error(`"${r.title}" changes ${q} from ${r.source} to ${r.target}, a place no evaluator reads`);
      }
      // Each "While …" clause of a personnel is a gain of its own (S'rrel has two).
      if (q !== 'selfGain' && titled.some((o) => o.source === r.source && q in o.changes)) {
        throw new Error(`two rows of "${r.title}" change ${q} from ${r.source}`);
      }
    }
    titled.push(r);
    map.set(key, titled);
  }
  return map;
}

const ROWS_BY_TITLE = rowsByTitle(MODIFIER_ROWS);

/** The rows of a title, lowercased, less its version suffix. */
export const modifierRowsOf = (titleKey: string): readonly ModifierRow[] => ROWS_BY_TITLE.get(titleKey) ?? [];

/**
 * The permission rows of `card` (a row of the card data) at `source` that forbid `quantity` and break the rule on
 * `view` (#1916): each row with no condition, or whose condition fails. One per rule broken, in row order.
 */
export function forbiddenBy(view: TableView, card: any, source: SourcePlace, quantity: PermissionQuantity): ModifierRow[] {
  return modifierRowsOf(rowTitleKey(card)).filter(
    (r) => r.source === source && r.changes[quantity] === 'forbid' && (!r.condition || !r.condition.holds(view)),
  );
}

/**
 * The titles with a row of one of `quantities` (a permission's too, #1915), or that `also` accepts, in the case of the
 * card data, each once, in row order.
 */
export function modifierTitles(quantities: readonly Quantity[], also?: (r: ModifierRow) => boolean): Map<string, { title: string }> {
  const map = new Map<string, { title: string }>();
  for (const r of MODIFIER_ROWS) {
    if ((quantities.some((q) => q in r.changes) || also?.(r)) && !map.has(r.title.toLowerCase()))
      map.set(r.title.toLowerCase(), { title: r.title });
  }
  return map;
}

// Whether `card` is a stopped personnel or ship, whose rows apply nowhere (#1942). Rulebook v4, Glossary ›
// "stopped", p. 20: "You cannot use the game text, attributes, icons, or any other characteristic of any of your
// personnel or ships that are stopped." The owner reads it to cover continuous text too. The same entry says
// equipment does not become stopped, so an equipment's rows apply whatever flag its instance carries.
const isStoppedSource = (card: ViewCard): boolean => !isEquipment(card) && 'stopped' in card && (card as ViewTableCard).stopped === true;

// The rows of `card` at `source` toward `target` that change `quantity`, and whose condition holds; none for a
// stopped source (#1942), the one gate of every amount evaluator.
function rowsAt(
  view: TableView,
  card: ViewCard | null | undefined,
  source: SourcePlace,
  target: TargetRelation,
  quantity: Quantity,
): ModifierRow[] {
  if (!card || !canUseAbilities(view, card)) return [];
  return modifierRowsOf(rowTitleKey(card.row)).filter(
    (r) => r.source === source && r.target === target && quantity in r.changes && (!r.condition || r.condition.holds(view)),
  );
}

/** The value of a delta on `c` (#1833): a counted change capped by its limit, a sum part by part. */
export const amountOf = (delta: Delta | undefined, c: AmountContext): number =>
  delta === undefined
    ? 0
    : typeof delta === 'number'
      ? delta
      : typeof delta === 'function'
        ? delta(c)
        : Array.isArray(delta)
          ? delta.reduce((sum: number, d: Delta) => sum + amountOf(d, c), 0)
          : countedAmount(delta as CountedChange<AmountContext>, c);

// A sum of the changes of `quantity`, each title once where a row says so.
function summer(quantity: AmountQuantity) {
  let sum = 0;
  const once = new Set<string>();
  return {
    add(
      view: TableView,
      card: ViewCard | null | undefined,
      source: SourcePlace,
      target: TargetRelation,
      c: Omit<AmountContext, 'view' | 'source'>,
    ) {
      if (!card) return;
      for (const r of rowsAt(view, card, source, target, quantity)) {
        if (r.eachTitleOnce) {
          if (once.has(r.title)) continue;
          once.add(r.title);
        }
        sum += amountOf(r.changes[quantity], { ...c, view, source: card });
      }
    },
    total: () => sum,
  };
}

/** The ship of a ship row with the id `id`, and its slot. */
export function shipOnRow(view: TableView, id: string): { slot: ViewMission; ship: ViewShip } | undefined {
  for (const slot of view.missions) {
    const ship = slot.ships.find((s) => s.id === id);
    if (ship) return { slot, ship };
  }
  return undefined;
}

/** The away team or the crew that holds the card `id`, with its slot and, for a crew, its ship; undefined elsewhere. */
export function groupOf(
  view: TableView,
  id: string,
): { slot: ViewMission; group: ViewTableCard[]; ship?: ViewShip; card: ViewTableCard } | undefined {
  for (const slot of view.missions) {
    const inTeam = slot.awayTeam.find((c) => c.id === id);
    if (inTeam) return { slot, group: slot.awayTeam, card: inTeam };
    for (const ship of slot.ships) {
      const inCrew = ship.crew.find((c) => c.id === id);
      if (inCrew) return { slot, group: ship.crew, ship, card: inCrew };
    }
  }
  return undefined;
}

/**
 * The Range of the ship `target` on the table (#1635, #1648, #1671, #1827): its printed Range, plus the rows of
 * itself, of the personnel of its crew, of the events placed on it and of the events placed on every mission card,
 * and for a ship on a ship row the rows of every personnel the player commands and of the core. Never below 0.
 * `target` is the view's ship when it is on a ship row, or the ship off the table with its crew. A stopped ship or
 * personnel adds no row (#1942, Glossary › "stopped", p. 20: "You cannot use the game text … of any of your
 * personnel or ships that are stopped"): `rowsAt` drops it.
 */
export function rangeOf(view: TableView, target: ModifierCard): number {
  const onRow = shipOnRow(view, target.id);
  const ship = onRow?.ship ?? target;
  const range = summer('range');
  const c = { target: ship, ship: onRow?.ship, rangeOf: (s: ModifierCard) => rangeOf(view, s) };
  range.add(view, ship, 'self', 'self', { ...c, slot: onRow?.slot });
  for (const p of ship.crew ?? []) range.add(view, p, 'aboard', 'itsShip', c);
  for (const event of ship.placedOn) range.add(view, event, 'placedOnShip', 'itsShip', c);
  for (const slot of view.missions) {
    if (!slot.card) continue;
    for (const event of slot.placedOn) range.add(view, event, 'missionCard', 'any', { ...c, slot });
  }
  if (onRow) {
    for (const p of personnel(view, { unstopped: false })) range.add(view, p, 'commanded', 'shipsOnRows', c);
    for (const event of view.core) range.add(view, event, 'core', 'shipsOnRows', c);
  }
  return Math.max(0, printedOf(ship, 'range') + range.total() + timedOf(view, ship.id, 'range'));
}

/**
 * An attribute of `target` on the table (#1664): its printed value, plus the rows of the events placed on each
 * mission card, each mission card, each ship of each ship row and each event of the core; for a card of an away
 * team or a crew, its own rows, the rows of the personnel and the equipment of its group (itself among them), its
 * ship's rows of its crew, and, unless `own` says no, its own gains the table counts (`selfGainsOn`, #2110); for a ship on a ship row, its own rows, the rows of its crew, of the events placed on
 * it, and of every personnel the player commands. Never below 0. Only an unstopped personnel or ship is a source
 * (#1942, Glossary › "stopped", p. 20: "You cannot use the game text, attributes, icons, or any other
 * characteristic of any of your personnel or ships that are stopped"), so a stopped personnel shows its printed
 * value plus the rows of other sources; equipment never stops.
 */
export function attributeOf(view: TableView, target: ModifierCard, quantity: Exclude<AmountQuantity, 'range'>, own: OwnGains = {}): number {
  // A personnel that cannot use its attributes (#2483) reads 0 for each, the owner's decision on #2483: everywhere.
  if (isPersonnel(target) && timedCannotUseOf(view, target.id)) return 0;
  const sum = summer(quantity);
  let gained = 0;
  const rangeOfShip = (s: ModifierCard) => rangeOf(view, s);
  const base = { rangeOf: rangeOfShip };
  const place = groupOf(view, target.id);
  const onRow = shipOnRow(view, target.id);
  const self = place?.card ?? onRow?.ship ?? target;
  for (const slot of view.missions) {
    if (!slot.card) continue;
    for (const event of slot.placedOn) sum.add(view, event, 'missionCard', 'any', { ...base, target: self, slot });
    sum.add(view, slot.card, 'mission', 'any', { ...base, target: self, slot });
    for (const ship of slot.ships) sum.add(view, ship, 'shipRow', 'any', { ...base, target: self, slot, ship });
  }
  for (const event of view.core) sum.add(view, event, 'core', 'any', { ...base, target: self });
  if (place) {
    const c = { ...base, target: self, slot: place.slot, group: place.group, ship: place.ship };
    sum.add(view, self, 'self', 'self', c);
    for (const source of place.group) {
      if (isPersonnel(source) || isEquipment(source)) sum.add(view, source, 'group', 'group', c);
    }
    if (place.ship) sum.add(view, place.ship, 'shipRow', 'crew', c);
    for (const p of personnel(view, { unstopped: false })) sum.add(view, p, 'commanded', 'commanded', c);
    if (own.gains !== false) for (const g of selfGainsOn(view, place)) gained += g.attrs?.[quantity as PersonnelQuantity] ?? 0;
  }
  if (onRow) {
    const c = { ...base, target: onRow.ship, slot: onRow.slot, ship: onRow.ship };
    sum.add(view, onRow.ship, 'self', 'self', c);
    for (const p of onRow.ship.crew) sum.add(view, p, 'aboard', 'itsShip', c);
    for (const event of onRow.ship.placedOn) sum.add(view, event, 'placedOnShip', 'itsShip', c);
    for (const p of personnel(view, { unstopped: false })) sum.add(view, p, 'commanded', 'shipsOnRows', c);
  }
  return Math.max(0, printedOf(target, quantity) + sum.total() + gained + timedOf(view, target.id, quantity));
}

/**
 * Whether the table counts a personnel's own gain (#2110): those with no span of their own (`attemptingMission`) and
 * no kind of mission, whose partner or table term the table can test. A gain only while facing a dilemma, only while
 * attempting a mission, or only at some missions waits for the attempt: the bot counts it, the table does not. A gain
 * "While this personnel is at" some mission (#2837, `here`) needs no attempt, so the table counts it.
 */
export const tableCountsGain = (g: SelfGain): boolean =>
  g.span === 'attemptingMission' &&
  (!g.mission || g.here === true) &&
  !g.per &&
  !g.attempting &&
  !g.to &&
  (g.partner !== undefined || g.table !== undefined || g.here === true);

/**
 * Whether the table counts the personnel's own gains, `selfGain` rows (#2110): yes by default. `personnelRowOnTable`
 * leaves them out of the row the dilemma bot reads, which counts each gain itself, the partner gains settled again
 * before each dilemma (#1357).
 */
export interface OwnGains {
  gains?: boolean;
}

// Whether the personnel at `place` is at a mission of the gain's `mission` (#2837, `SelfGain.here`). A planet mission asks
// for an away team: "If a card is on a planet, it is present with any other personnel and equipment" there, and one aboard
// a ship with those aboard it (Other Important Rules › Present, p. 13).
const isAt = (g: SelfGain, place: { slot: ViewMission; ship?: ViewShip }): boolean => {
  const row = place.slot.card?.row;
  return (
    !!row &&
    !(g.mission?.missiontype === 'p' && place.ship) &&
    gainHoldsAt(personnelGainOf(g), attemptedMissionOf({ ...row, points: place.slot.points }))
  );
};

// The printed traits of the other personnel of the group of `place.card`, a stopped one too (#1667): those a partner term reads.
const partnersOf = (place: { card: ViewTableCard; group: ViewTableCard[] }) =>
  place.group.filter((p) => p.id !== place.card.id && isPersonnel(p) && p.row).map((p) => partnerTraitsOf(p.row));

/**
 * The gains to itself (#2110) of the unstopped personnel `place.card` that the table counts (`tableCountsGain`) and
 * that hold on `view`: each partner term over the printed traits of the other personnel of its group, a stopped one
 * too (#1667, `othersIn`), and each table term over the facts of the view (`tableFactsOf`).
 */
function selfGainsOn(
  view: TableView,
  place: { slot: ViewMission; card: ViewTableCard; group: ViewTableCard[]; ship?: ViewShip },
): SelfGain[] {
  let facts: BotTableFacts | undefined;
  const others = partnersOf(place);
  return rowsAt(view, place.card, 'self', 'self', 'selfGain').flatMap((r) => {
    const g = r.changes.selfGain!;
    if (!tableCountsGain(g)) return [];
    if (g.here && !isAt(g, place)) return [];
    if (g.partner && !partnersMeet(g.partner, others)) return [];
    if (g.table && !tableConditionHolds(g.table, (facts ??= tableFactsOf(view)))) return [];
    return [g];
  });
}

/**
 * The change of the Consume count of a dilemma revealed at the mission of slot `index` (#2485): the sum of the `consume`
 * rows of the events placed on its mission card, Debate Over Dinner's -1. The caller adds it to the count the dilemma
 * indicates and floors the sum at 0.
 */
export function consumeChangeAt(view: TableView, index: number): number {
  const slot = view.missions.find((m) => m.index === index);
  if (!slot?.card) return 0;
  return slot.placedOn.reduce(
    (sum, event) => sum + rowsAt(view, event, 'missionCard', 'any', 'consume').reduce((s, r) => s + (r.changes.consume ?? 0), 0),
    0,
  );
}

/**
 * The replacements of the destination "your headquarters mission" that cover a placed card of `type` (#2487): the
 * `hqPlacement` of each event placed on one of the player's mission cards, in slot order. Finding Our Way "Plays on your
 * {Caretaker's Array}", so it stands there, and it applies only while it is in play there.
 */
export function headquartersPlacementsOf(view: TableView, type: string): AboardPlacement[] {
  const want = type.toLowerCase();
  return view.missions.flatMap((slot) =>
    slot.placedOn.flatMap((event) =>
      rowsAt(view, event, 'missionCard', 'any', 'hqPlacement').flatMap((r) =>
        r.changes.hqPlacement?.aboard && r.changes.hqPlacement.types.includes(want) ? [r.changes.hqPlacement] : [],
      ),
    ),
  );
}

/**
 * The rules of the cards placed beneath the mission card `card` (#2863), from its own `beneath` rows, merged; none on an
 * empty slot. Read from the card alone, as the move primitive has no view: a mission card's text is in force while it
 * is in play, and "Cards beneath this mission are not in play" asks nothing of a move.
 */
export function beneathRulesOf(card: Record<string, unknown> | null | undefined): BeneathRules {
  if (!card) return {};
  return modifierRowsOf(rowTitleKey(card))
    .filter((r) => r.source === 'mission' && r.target === 'self')
    .reduce<BeneathRules>((rules, r) => ({ ...rules, ...r.changes.beneath }), {});
}

/**
 * The change of the points of the mission `mission` (#2926): the `points` rows of its own mission card (`self`) and of
 * every mission card of the player's slots (`any`), summed. A headquarters mission is worth no points, so it has none:
 * the card prints a grey sphere in its point box (Types of Cards › Mission, p. 5: "*Planet* missions and *space*
 * missions are worth points to you"). The rows read `view` as it stands, with the printed points, so no change reads
 * another.
 */
export function pointsChangeOf(view: TableView, mission: ViewMission): number {
  if (!mission.card || mission.type === 'h') return 0;
  let sum = 0;
  for (const slot of view.missions) {
    if (!slot.card) continue;
    const add = (target: TargetRelation) => {
      for (const r of rowsAt(view, slot.card, 'mission', target, 'points'))
        sum += r.changes.points!({ view, source: slot.card!, slot, mission });
    };
    add('any');
    if (slot.index === mission.index) add('self');
  }
  return sum;
}

/**
 * The reduction of each attribute requirement of the mission `mission` (#2928): the `requirementAttributes` rows of its
 * own mission card, summed. A headquarters mission has no requirements, so none.
 */
export function requirementAttributesReductionOf(view: TableView, mission: ViewMission): number {
  if (!mission.card || mission.type === 'h') return 0;
  const id = mission.card.id;
  // A timed change keyed to the mission card (#2954, Chakotay Steadfast Commander's "reduce all attribute requirements of
  // that mission by 2 for each of your completed space missions until the end of that mission attempt"), on the attempt.
  const timed = (view.timed ?? []).reduce((sum, t) => {
    const r = t.targetId === id ? t.requirement : undefined;
    return sum - (r && 'reduceAttributes' in r ? r.reduceAttributes : 0);
  }, 0);
  return rowsAt(view, mission.card, 'mission', 'self', 'requirementAttributes').reduce(
    (sum, r) => sum + countedAmount(r.changes.requirementAttributes!, { view, source: mission.card!, slot: mission, mission }),
    timed,
  );
}

/** A replacement of the destination "your headquarters mission" aboard a ship (#2487). */
type AboardPlacement = Extract<HeadquartersPlacement, { aboard: unknown }>;

/**
 * The mission slots that a place of a card of `type` "at your headquarters mission" may use instead (#2863), in slot
 * order: each mission of the player's whose own card has a `here` replacement that covers the type, Caretaker's Array
 * Protect Ocampa's "When a card instructs you to place a ship at your [H] mission, that ship may be placed here
 * instead."; each mission whose card has an event placed on it with such a replacement (#2959), To Rule in Hell's "that
 * personnel may be placed at this mission"; and with `placed`, the card being placed, each mission that passes the `at`
 * of a replacement of its own (#2959), U.S.S. Relativity's "you may place it at your [Fed] space mission".
 */
export function headquartersPlacementMissionsOf(view: TableView, type: string, placed?: ViewCard | null): number[] {
  const want = type.toLowerCase();
  const covers = (r: ModifierRow) => !!r.changes.hqPlacement?.types.includes(want);
  const own = rowsAt(view, placed, 'self', 'self', 'hqPlacement').filter(covers);
  const atOwn = new Set(
    own.flatMap((r) => (r.changes.hqPlacement?.at ? missions(view, r.changes.hqPlacement.at).map((m) => m.index) : [])),
  );
  return view.missions.flatMap((slot, i) =>
    rowsAt(view, slot.card, 'mission', 'self', 'hqPlacement').some((r) => covers(r) && r.changes.hqPlacement?.here === true) ||
    slot.placedOn.some((event) =>
      rowsAt(view, event, 'missionCard', 'any', 'hqPlacement').some((r) => covers(r) && r.changes.hqPlacement?.here === true),
    ) ||
    atOwn.has(slot.index ?? i)
      ? [slot.index ?? i]
      : [],
  );
}

/** The sum of the changes of `quantity` an ability made to the card `id` for the rest of the attempt (#1835). */
export const timedOf = (view: TableView, id: string, quantity: AmountQuantity): number =>
  (view.timed ?? []).reduce((sum, t) => sum + (t.targetId === id ? (t.changes[quantity] ?? 0) : 0), 0);

/** The skills an ability made the card `id` gain for a time (#1958), each once per level, in the order of the uses. */
export const timedSkillsOf = (view: TableView, id: string): string[] =>
  (view.timed ?? []).flatMap((t) => (t.targetId === id ? (t.skills ?? []) : []));

/** The species a timed change made the card `id` become (#2945), the latest one's; undefined: its printed species. */
export const timedSpeciesOf = (view: Pick<TableView, 'timed'>, id: string): string | undefined =>
  (view.timed ?? []).reduce<string | undefined>((species, t) => (t.targetId === id && t.species ? t.species : species), undefined);

/**
 * Whether a timed change made the card `id` lose all of its skills (#2399, Stricken Dumb): it then has none, save those
 * every such loss keeps (`timedSkillsKeptOf`, #3273).
 */
export const timedSkillLossOf = (view: TableView, id: string): boolean => timedSkillsKeptOf(view, id) !== undefined;

/**
 * The skills the timed losses of all skills of the card `id` leave it (#3273): undefined with no such loss, else the
 * skills each of them keeps (`TimedChange.keptSkills`), every level of each. A skill survives only when every loss keeps
 * it, so a Stricken Dumb on top of Forra Gegen's "except Honor" takes Honor too, and a `cannotUse` (#2483) keeps none.
 */
export function timedSkillsKeptOf(view: Pick<TableView, 'timed'>, id: string): SkillsKept | undefined {
  const losses = (view.timed ?? []).filter((t) => t.targetId === id && (t.losesSkills === true || t.cannotUse === true));
  if (!losses.length) return undefined;
  const keptBy = (t: TimedChange) => (t.cannotUse ? [] : (t.keptSkills ?? []));
  return losses.slice(1).reduce((kept, t) => kept.filter((k) => keptBy(t).includes(k)), keptBy(losses[0]));
}

/** The fields of a `TimedChange` that make its target lose all of its skills save `except` (#2399, #3273). */
export const allSkillsLoss = (except: SkillsKept = []): Pick<TimedChange, 'losesSkills' | 'keptSkills'> => ({
  losesSkills: true,
  ...(except.length ? { keptSkills: [...except] } : {}),
});

/** The skills a timed change made the card `id` lose (#2610), every level of each, each once. */
export const timedLostSkillsOf = (view: Pick<TableView, 'timed'>, id: string): string[] => [
  ...new Set((view.timed ?? []).flatMap((t) => (t.targetId === id ? (t.lostSkills ?? []) : []))),
];

/** The levels of skills a timed change made the card `id` lose (#2984), once per level, in the order of the changes. */
export const timedReducedSkillsOf = (view: Pick<TableView, 'timed'>, id: string): string[] =>
  (view.timed ?? []).flatMap((t) => (t.targetId === id ? (t.reducedSkills ?? []) : []));

/**
 * The skill levels `levels` (once per level) without one level of each of `reduced` (#2984), the first found, matched
 * without case; a level it does not have is lost from none.
 */
export function withoutReducedLevels(levels: readonly string[], reduced: readonly string[]): string[] {
  const out = [...levels];
  for (const k of reduced) {
    const at = out.findIndex((x) => x.toLowerCase() === k.toLowerCase());
    if (at >= 0) out.splice(at, 1);
  }
  return out;
}

/** The keywords a timed change made the card `id` lose (#2610), lowercased, each once. */
export const timedLostKeywordsOf = (view: Pick<TableView, 'timed'>, id: string): string[] => [
  ...new Set((view.timed ?? []).flatMap((t) => (t.targetId === id ? (t.lostKeywords ?? []) : []))),
];

/**
 * Whether the card `id` cannot use its abilities, attributes and skills for a time (#2483, `TimedChange.cannotUse`,
 * Deal With the Count Man). It implies the loss of its skills (`timedSkillLossOf`).
 */
export const timedCannotUseOf = (view: Pick<TableView, 'timed'>, id: string): boolean =>
  (view.timed ?? []).some((t) => t.targetId === id && t.cannotUse === true);

/**
 * Whether the card `id` cannot be stopped by dilemmas for a time (#2685, `TimedChange.cannotBeStoppedByDilemmas`, Leap of
 * Faith's "until the end of this turn").
 */
export const timedCannotBeStoppedOf = (view: Pick<TableView, 'timed'>, id: string): boolean =>
  (view.timed ?? []).some((t) => t.targetId === id && t.cannotBeStoppedByDilemmas === true);

/** Whether the card `id` cannot be killed by dilemmas for a time (#2869, `TimedChange.cannotBeKilledByDilemmas`). */
export const timedCannotBeKilledOf = (view: Pick<TableView, 'timed'>, id: string): boolean =>
  (view.timed ?? []).some((t) => t.targetId === id && t.cannotBeKilledByDilemmas === true);

/**
 * Whether the personnel `card` cannot be stopped by dilemmas (#2920): for a time (`timedCannotBeStoppedOf`, Leap of
 * Faith), or by a `byDilemmas` row of its own whose condition holds on `view` (Mullibok Gnarled and Battered Old Tree).
 */
export const cannotBeStoppedByDilemmasOf = (view: TableView, card: ViewCard): boolean =>
  timedCannotBeStoppedOf(view, card.id) ||
  rowsAt(view, card, 'self', 'self', 'byDilemmas').some((r) => r.changes.byDilemmas?.stop && !r.changes.byDilemmas.when);

/**
 * Whether the personnel `card` cannot be killed by dilemmas (#2920): for a time (`timedCannotBeKilledOf`, George Primmin
 * Starfleet Security), or by a `byDilemmas` row of its own whose condition holds on `view` (Mullibok Gnarled and Battered
 * Old Tree, Dukat Pah-Wraith Puppet).
 */
export const cannotBeKilledByDilemmasOf = (view: TableView, card: ViewCard): boolean =>
  timedCannotBeKilledOf(view, card.id) ||
  rowsAt(view, card, 'self', 'self', 'byDilemmas').some((r) => r.changes.byDilemmas?.kill && !r.changes.byDilemmas.when);

/**
 * Whether a card can use its abilities (#2483): not a stopped personnel or ship (#1942, Glossary › stopped, p. 20), and
 * not a card marked by `timedCannotUseOf`. The modifier rows read it for every source.
 */
export const canUseAbilities = (view: TableView, card: ViewCard): boolean => !isStoppedSource(card) && !timedCannotUseOf(view, card.id);

/** The changes `card` makes to the selections of a dilemma it faces (#2827, `FacedSelection`); none for a stopped card. */
export const facedSelectionsOf = (view: TableView, card: ViewCard): FacedSelection[] =>
  rowsAt(view, card, 'self', 'self', 'facedSelection').flatMap((r) => r.changes.facedSelection ?? []);

/**
 * The personnel that count as in combat for some cards only, while a mission attempt is under way (#3272), the view's
 * `asIfInCombat`: for each `asIfInCombat` row of an unstopped attempting personnel, that personnel and each other
 * unstopped attempting personnel of its group that passes the row's `who`, for the cards of the group with the row's
 * keyword as the table changes it (`keywordsOf`, so a personnel that gains Hand Weapon is one while it has it). "While
 * this personnel is attempting a mission" is the whole attempt (Glossary › attempting missions, p. 16), so a stopped
 * source, one out of the attempting group, or no attempt at all gives none. No combat begins, so `inCombat` stays as it is.
 */
export function asIfInCombatOf(view: TableView): NonNullable<TableView['asIfInCombat']> {
  if (!view.attempt) return [];
  const attempting = attemptingPersonnelAt(view, view.attempt.missionIndex);
  return attempting.flatMap((source) =>
    rowsAt(view, source, 'unstopped', 'group', 'asIfInCombat').flatMap((r) => {
      const { keyword, who } = r.changes.asIfInCombat!;
      const group = groupOf(view, source.id)?.group ?? [];
      const sources = group.filter((c) => keywordsOf(view, c).includes(keyword)).map((c) => c.id);
      const personnel = attempting.filter((p) => p.id === source.id || who(p)).map((p) => p.id);
      return sources.length ? [{ personnel, sources }] : [];
    }),
  );
}

/** The keywords the timed changes gave the card `id` (#2398), lowercased, each once. */
export const timedKeywordsOf = (view: TableView, id: string): string[] => [
  ...new Set((view.timed ?? []).flatMap((t) => (t.targetId === id ? (t.keywords ?? []) : []))),
];

/**
 * The skills `target`, a personnel of an away team or a crew, gains on the table (#1836): the `skills` rows of each
 * unstopped personnel and equipment of its group, of its ship for a crew when it is unstopped (#1942), and of each
 * core event, whose condition holds and
 * whose `who` and `where` it passes, then, unless `own` says no, its own gains the table counts (`selfGainsOn`,
 * #2110), in that order. Each skill once per level a row gives; a card off the table
 * gains none.
 */
export function skillsGainedOf(view: TableView, target: ModifierCard, own: OwnGains = {}): string[] {
  const place = groupOf(view, target.id);
  if (!place || !isPersonnel(place.card)) return [];
  const self = place.card;
  const rangeOfShip = (s: ModifierCard) => rangeOf(view, s);
  const c = { rangeOf: rangeOfShip, target: self, slot: place.slot, group: place.group, ship: place.ship };
  const gained: string[] = [];
  const add = (card: ViewCard, source: SourcePlace, relation: TargetRelation) => {
    for (const r of rowsAt(view, card, source, relation, 'skills')) {
      const g = r.changes.skills!;
      const { unique, ...traits } = g.who ?? {};
      if (unique !== undefined && self.unique !== unique) continue;
      if (Object.keys(traits).length && !cardHasTraits(traits, self)) continue;
      if (g.where && !g.where({ ...c, view, source: card })) continue;
      gained.push(...g.gain);
    }
  };
  for (const source of place.group) if (isPersonnel(source) || isEquipment(source)) add(source, 'group', 'group');
  if (place.ship) add(place.ship, 'shipRow', 'crew');
  for (const event of view.core) add(event, 'core', 'any');
  for (const source of atMissionOf(place.slot)) if (isPersonnel(source)) add(source, 'commanded', 'atMission');
  for (const source of personnel(view, { unstopped: false })) add(source, 'commanded', 'commanded');
  if (own.gains !== false) for (const g of selfGainsOn(view, place)) gained.push(...(g.skills ?? []));
  return gained;
}

/** The cards at a mission of the view: its away team and the crew of each ship there. */
const atMissionOf = (slot: ViewMission): ViewTableCard[] => [...slot.awayTeam, ...slot.ships.flatMap((ship) => ship.crew)];

/**
 * The skills `target` loses by its own text on the table (#2837), one level each: the `loses` of its own gains the table
 * counts (`selfGainsOn`), "he loses Honor and gains …". The bot's rows leave them out, as they leave out its own gains.
 */
export function skillsLostOf(view: TableView, target: ModifierCard): string[] {
  const place = groupOf(view, target.id);
  return place && isPersonnel(place.card) ? selfGainsOn(view, place).flatMap((g) => g.loses ?? []) : [];
}

// The fields of each mission of the view's slots that a keyword change's condition reads, its points the current ones
// (#2926); an empty slot holds none.
const missionsOfView = (view: TableView): AttemptedMission[] =>
  view.missions.flatMap((m) => (m.card?.row ? [attemptedMissionOf({ ...m.card.row, points: m.points })] : []));

/**
 * The keyword changes in force on `target`, a personnel the player commands (#1363, #2111): the `keywords` rows of
 * each unstopped ship of each ship row (#1942) whose condition holds over the missions of the view and whose `who`
 * the target's printed traits pass, in slot and ship order, then, unless `own` is false, the rows of the personnel
 * itself (#2838) whose table condition holds. A card of no away team or crew gets none.
 */
export function keywordChangesOn(view: TableView, target: ModifierCard, own = true): KeywordChange[] {
  const place = groupOf(view, target.id);
  if (!place || !isPersonnel(place.card)) return [];
  const missions = missionsOfView(view);
  // The keywords a timed change gave it (#2398, The Enemy of My Enemy) follow the rows' changes.
  const timed = timedKeywordsOf(view, target.id);
  // The keywords a timed change made it lose (#2610, Reconfigure) follow, so the loss is applied last.
  const lost = timedLostKeywordsOf(view, target.id);
  return [
    ...view.missions.flatMap((slot) =>
      slot.ships.flatMap((ship) =>
        rowsAt(view, ship, 'shipRow', 'commanded', 'keywords').flatMap((r) => {
          const k = r.changes.keywords!;
          return keywordChangeHolds(k, missions) && cardHasTraits(k.who, place.card) ? [k] : [];
        }),
      ),
    ),
    // A personnel at its mission (#2837, Marouk Sovereign of Acamar): each row of an unstopped one there.
    ...atMissionOf(place.slot).flatMap((source) =>
      isPersonnel(source)
        ? rowsAt(view, source, 'commanded', 'atMission', 'keywords').flatMap((r) => {
            const k = r.changes.keywords!;
            return keywordChangeHolds(k, missions) && cardHasTraits(k.who, place.card) ? [k] : [];
          })
        : [],
    ),
    ...(own
      ? rowsAt(view, place.card, 'self', 'self', 'keywords').flatMap((r) => {
          const k = r.changes.keywords!;
          if (k.partner && !partnersMeet(k.partner, partnersOf(place))) return [];
          return !k.table || tableConditionHolds(k.table, tableFactsOf(view)) ? [k] : [];
        })
      : []),
    ...(timed.length ? [{ who: {}, gain: timed }] : []),
    ...(lost.length ? [{ who: {}, lose: lost }] : []),
  ];
}

/**
 * The facts of the view that the dilemma bot's table conditions read (`botTableFactsOfView`), the keyword changes in force
 * (#2111). A personnel's change of its own keywords (#2838) is left out: its table condition reads these facts.
 */
export const tableFactsOf = (view: TableView): BotTableFacts => botTableFactsOfView(view, (c) => keywordChangesOn(view, c, false));

/**
 * Whether the personnel `target` has lost all of its skills by its own text on the table (#2838): its `skillLoss` row,
 * while its table condition holds or its partners are present, another personnel of its group, a stopped one too, as
 * `selfGainsOn` counts them. A stopped personnel uses no text of its own (`rowsAt`).
 */
export function skillsLostBySelf(view: TableView, target: ModifierCard): boolean {
  const place = groupOf(view, target.id);
  if (!place || !isPersonnel(place.card)) return false;
  return rowsAt(view, place.card, 'self', 'self', 'skillLoss').some((r) => {
    const { table, partner } = r.changes.skillLoss!;
    if (table && !tableConditionHolds(table, tableFactsOf(view))) return false;
    const others = place.group.filter((p) => p.id !== place.card.id && isPersonnel(p) && p.row).map((p) => partnerTraitsOf(p.row));
    return !partner || others.filter((t) => partner.anyOf.some((test) => passesPartnerTest(test, t))).length >= partner.count;
  });
}

/**
 * The icon changes of the core's cards (#2570), each `icons` row of each card's row in core order. A core card is
 * never stopped, and an icon row has no condition (`rowsByTitle`), so the rows need no view.
 */
export const iconChangesOfCore = (core: readonly any[]): IconChange[] =>
  core.flatMap((row) =>
    row ? modifierRowsOf(rowTitleKey(row)).flatMap((r) => (r.source === 'core' && r.changes.icons ? [r.changes.icons] : [])) : [],
  );

/**
 * The icon changes a ship gives its crew (#2840), each `icons` row of the row `ship` whose condition holds: with
 * `commanderAboard`, one of `aboard`, the rows of its unstopped personnel, is the ship's Commander. Plain data, as those of
 * the core, for the table view reads them while it builds. The caller asks for no stopped ship: its text cannot be used
 * (Glossary › stopped, p. 20).
 */
export const iconChangesOfShip = (ship: any, aboard: readonly any[]): IconChange[] =>
  modifierRowsOf(rowTitleKey(ship)).flatMap((r) => {
    const change = r.source === 'shipRow' ? r.changes.icons : undefined;
    if (!change) return [];
    const commanded = aboard.some((p) => isCommanderOf(String(p.keywords ?? ''), rowCardTitleOf(ship)));
    return !change.commanderAboard || commanded ? [change] : [];
  });

/**
 * The row `row` of an unstopped personnel aboard the ship `ship` (a row): with a `commandsShipAboard` change the ship
 * passes (#3091, Rinnak Pire), its keywords name the ship, "Commander: <card title>.", so `isCommanderOf` reads him as a
 * printed Commander; else the row itself.
 */
export function rowAboard<R>(row: R, ship: any): R {
  const own = modifierRowsOf(rowTitleKey(row as any)).find((r) => r.changes.commandsShipAboard)?.changes.commandsShipAboard;
  if (!own || !ship || String(ship.unique ?? '').toLowerCase() === 'y' || !hasWord(ship.affiliation, own.affiliation)) return row;
  const keywords = String((row as any).keywords ?? '').trim();
  return { ...row, keywords: `${keywords} Commander: ${rowCardTitleOf(ship)}.`.trim() };
}

/** The card title of the personnel that staffs the ship `ship` (a row) while aboard (#2840), or undefined for no such text. */
export const staffedByTitleOf = (ship: any): string | undefined =>
  modifierRowsOf(rowTitleKey(ship)).find((r) => r.changes.staffedByTitle)?.changes.staffedByTitle;

/**
 * The changes of the staffing requirements of the ship `ship` (a row) (#3271): each `staffing` row of each card of the
 * core, `core` rows, then of each of `aboard`, the rows of its unstopped personnel (a stopped one cannot use its text,
 * Glossary › stopped, p. 20), each whose `shipClass` the ship's class passes. Plain data, as the icon changes, for the
 * table view reads whether a ship is staffed while it builds.
 */
export const staffingChangesOf = (ship: any, core: readonly any[], aboard: readonly any[]): StaffingChange[] => {
  const shipClass = String(ship?.class ?? '').toLowerCase();
  const of = (row: any, source: SourcePlace): StaffingChange[] =>
    row
      ? modifierRowsOf(rowTitleKey(row)).flatMap((r) => {
          const change = r.source === source ? r.changes.staffing : undefined;
          return change && (!change.shipClass || change.shipClass === shipClass) ? [change] : [];
        })
      : [];
  return [...core.flatMap((row) => of(row, 'core')), ...aboard.flatMap((row) => of(row, 'aboard'))];
};

/** Whether the ship `ship` (a row) may begin an engagement at a headquarters mission (#3068, Queen's Borg Cube). */
export const engagesAtHeadquartersOf = (ship: any): boolean => modifierRowsOf(rowTitleKey(ship)).some((r) => r.changes.hqEngagement);

/** The icons of `card` after each change whose `who` its printed traits pass: the lost icons leave, then each gained one joins. */
export function withIconChanges(card: ViewTableCard, changes: readonly IconChange[]): string[] {
  let out = card.icons.slice();
  for (const c of changes) {
    const { unique, ...traits } = c.who;
    if (!cardHasTraits(traits, card) || (unique && !card.unique)) continue;
    out = out.filter((i) => !c.lose?.includes(i));
    for (const i of c.gain ?? []) if (!out.includes(i)) out.push(i);
  }
  return out;
}

/**
 * The Regions that the cards placed on a mission card give it (#2571), each once, in order: the `regions` rows of each
 * card's row. Plain data with no condition (`rowsByTitle`), so a mission's row in play needs no view.
 */
export const regionsGainedOf = (placedOn: readonly any[]): string[] => [
  ...new Set(
    placedOn.flatMap((row) =>
      row ? modifierRowsOf(rowTitleKey(row)).flatMap((r) => (r.source === 'missionCard' && r.changes.regions) || []) : [],
    ),
  ),
];

/** The keywords of `target` on the table (#2111), lowercased: its printed ones after `keywordChangesOn`. */
export const keywordsOf = (view: TableView, target: ViewTableCard): string[] =>
  withKeywordChanges(target.keywords, keywordChangesOn(view, target));

/**
 * The keyword changes in force for a deck with no table (#2111), the dilemma lab's fact: the `keywords` rows of each
 * title of `titles` (the deck's list, each less its version suffix) whose condition holds over `missions`, the
 * deck's missions, the headquarters too. A change of the personnel at a mission (#2837) needs a table, and a personnel's
 * change of its own keywords (#2838) reads one, so both are left out.
 */
export function keywordChangesInForce(titles: readonly string[], missions: readonly AttemptedMission[]): KeywordChange[] {
  return titles.flatMap((title) =>
    modifierRowsOf(rowTitleKey({ name: title })).flatMap((r) =>
      r.target === 'commanded' && r.changes.keywords && keywordChangeHolds(r.changes.keywords, missions) ? [r.changes.keywords] : [],
    ),
  );
}

/** What a move adds between two different quadrants (#1635). */
export const QUADRANT_SPAN = 2;

/**
 * What a move takes off between two missions of the same Region (#1941). Rulebook v4, "2. Execute Orders" ›
 * "Order – Move a Ship", p. 10: "If the two missions have the same "Region: X" keyword, subtract two."
 */
export const REGION_SPAN = 2;

/** Whether the two missions share a "Region: X" keyword. */
export const shareRegion = (from: ViewCard, to: ViewCard): boolean => {
  const of = (c: ViewCard) => regionsOf(String(c.row?.keywords ?? ''));
  const theirs = of(to);
  return of(from).some((r) => theirs.includes(r));
};

/**
 * The span total of a move of `ship` from the mission card `from` to `to` (#1635, #1648, #1827): the printed spans,
 * plus 2 when both slots hold a mission and their quadrants differ, unless a row of either mission, of the ship or
 * of the core waives it, less 2 when the two missions share a Region (#1941), both rules of the game; then, when both
 * slots hold a mission, the set values, then the reductions, each read from the core in core order, the two missions,
 * the ship, each unstopped personnel aboard it and each mission card of `view` (#2154), and a floor of 0. A caller
 * with no `view` gives the core alone, and no mission card's row applies.
 *
 * The order of the card effects is the rulebook's (#1945). Rulebook v4, Glossary › "modifications", p. 18: "2) Replace:
 * Any effects that use some form of the verbs "to replace" or "to become" occur. 3) Modify: Any effects that add,
 * increase, or reduce an aspect of a card by a specific amount occur. … 5) Zero: Any number that is less than zero
 * becomes zero." So a set value (Shadows of the Night's "the Range required becomes 5") reads the total before the
 * reductions (Hurried Departure's "subtract 3"), and they come off what it set. The quadrant waivers and the two
 * rules of the game build the total the Replace step reads; they are not Modify effects. `rangeOf` and
 * `attributeOf` sum and then floor (Modify, then Zero), and the practice attempt replaces a mission's requirements
 * (`replacedRequirementsOf`, #1909) before it adds to them (Replace, then Modify), so all follow the same order.
 */
export function spanOf(
  from: ViewCard | null,
  to: ViewCard | null,
  ship: ModifierCard,
  core: readonly ViewCard[],
  view: TableView = viewOfCore(core),
): number {
  return spanPartsOf(from, to, ship, core, view).total;
}

/** The key a move records for a "once each turn" span reduction (#2957): its source card and the row's place among its title's rows. */
export const spanOnceKeyOf = (source: ViewCard, row: ModifierRow): string =>
  `${source.id}:${modifierRowsOf(rowTitleKey(source.row)).indexOf(row)}`;

/**
 * The "once each turn" span reductions a move uses (#2957), by `spanOnceKeyOf`: those that took something off its
 * total. The move records them in `TableState.spanOnce`, and none of them applies again that turn (Shuttlepod Two's
 * "You may do this only once each turn.").
 */
export function spanOnceUsedBy(
  from: ViewCard | null,
  to: ViewCard | null,
  ship: ModifierCard,
  core: readonly ViewCard[],
  view: TableView = viewOfCore(core),
): string[] {
  return spanPartsOf(from, to, ship, core, view).once;
}

function spanPartsOf(
  from: ViewCard | null,
  to: ViewCard | null,
  ship: ModifierCard,
  core: readonly ViewCard[],
  view: TableView,
): { total: number; once: string[] } {
  const quadrant = (c: ViewCard) =>
    String(c.row?.quadrant ?? '')
      .trim()
      .toLowerCase();
  const rows = (card: ViewCard, source: SourcePlace, q: Quantity) =>
    modifierRowsOf(rowTitleKey(card.row)).filter((r) => r.source === source && q in r.changes);
  let total = (from ? printedOf(from, 'span') : 0) + (to ? printedOf(to, 'span') : 0);
  if (from && to && quadrant(from) && quadrant(to) && quadrant(from) !== quadrant(to)) {
    const waives = (source: ViewCard, place: SourcePlace) =>
      rows(source, place, 'quadrantWaiver').some((r) => r.changes.quadrantWaiver?.({ source, from, to, ship, view }));
    const waived =
      waives(from, 'moveMission') || waives(to, 'moveMission') || waives(ship, 'moveShip') || core.some((c) => waives(c, 'core'));
    if (!waived) total += QUADRANT_SPAN;
  }
  if (from && to && shareRegion(from, to)) total -= REGION_SPAN;
  const once: string[] = [];
  if (!from || !to) return { total: Math.max(0, total), once };
  // Every place a span row stands (#2154): the core, in core order, then the two missions of the move, the ship,
  // each personnel aboard it, and the mission card of each of the player's slots. A stopped personnel's rows apply
  // nowhere (#1942).
  const sources: [ViewCard, SourcePlace][] = [
    ...core.map((c): [ViewCard, SourcePlace] => [c, 'core']),
    [from, 'moveMission'],
    [to, 'moveMission'],
    [ship, 'moveShip'],
    ...(ship.crew ?? []).filter((p) => isPersonnel(p) && canUseAbilities(view, p)).map((p): [ViewCard, SourcePlace] => [p, 'aboard']),
    ...view.missions.flatMap((m): [ViewCard, SourcePlace][] => (m.card ? [[m.card, 'mission']] : [])),
  ];
  for (const [source, place] of sources) {
    for (const r of rows(source, place, 'span')) {
      const change = r.changes.span;
      if (change && 'set' in change) total = change.set({ source, from, to, ship, view }, total);
    }
  }
  for (const [source, place] of sources) {
    for (const r of rows(source, place, 'span')) {
      const change = r.changes.span;
      if (!change || !('reduce' in change)) continue;
      const key = change.onceEachTurn ? spanOnceKeyOf(source, r) : undefined;
      if (key && view.spanOnce?.includes(key)) continue;
      const reduced = change.reduce({ source, from, to, ship, view });
      total -= reduced;
      if (key && reduced > 0) once.push(key);
    }
  }
  return { total: Math.max(0, total), once };
}

// The view `spanOf` reads when its caller gives none: the core alone, no slot.
const viewOfCore = (core: readonly ViewCard[]): TableView => ({
  missions: [],
  core: [...core],
  hand: [],
  discard: [],
  drawDeck: [],
  dilemmaPile: [],
  dilemmaPileIsBot: false,
  brig: [],
  events: [],
  score: 0,
  turn: 1,
  segment: 'playAndDraw',
  rangeUsed: {},
  plays: [],
  pending: [],
});
