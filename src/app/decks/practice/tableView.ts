// The table view of a `TableState` (#1875): every mission slot with its away team, its ships and their crews,
// the stopped personnel too, the core, the piles, the brig and the events the player commands. The plays and
// the pending discounts of the turn come from the log, so the caller passes them. `costFactsOf` projects the
// cost models' `CostFacts` from it (#1876), and the bot's table input is a projection of it (#1879).

import { requirementTextsOf } from '../../../lib/requirementRules';
import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf, rowCardTitleOf } from '../../../lib/cardTitle';
import type { CostTurnPlay, PendingDiscount } from '../../../lib/costModels/model';
import { partnerTraitsOf } from '../../../lib/dilemmaBot/simulator';
import {
  asIfInCombatOf,
  iconChangesOfCore,
  iconChangesOfShip,
  pointsChangeOf,
  rowAboard,
  withIconChanges,
  type IconChange,
} from '../../../lib/modifiers';
import { personnel, regionsOf } from '../../../lib/tableView';
import type {
  FacedDilemma,
  TableView,
  ViewCard,
  ViewEvent,
  ViewMission,
  ViewPileCard,
  ViewShip,
  ViewTableCard,
} from '../../../lib/tableView';
import { inPlayRowOf } from './keptAffiliation';
import { isStaffed } from './game/staffed';
import { facedDilemmaOf } from './facedDilemma';
import { involvedInProgressOf } from './game/combatsInProgress';
import type { Attempt, CardInstance, MissionSlot, TableState } from './tableReducer';

const text = (v: unknown): string => String(v ?? '').toLowerCase();

/** Whether a dilemma's row has the keyword Consume, "Consume: 2.". */
export const isConsume = (row: { keywords?: unknown } | null | undefined): boolean => /(^|\.)\s*consume\b/.test(text(row?.keywords));

/** The icons of an affiliation field that is a list of icons, "[fed][sf]"; a sentence gives none (#1696). */
export const iconsOf = (affiliation: string): string[] =>
  /^(\[[a-z0-9]+\])+$/.test(affiliation) ? (affiliation.match(/\[[a-z0-9]+\]/g) ?? []) : [];

export { regionsOf } from '../../../lib/tableView';

export const keywordsOf = (c: CardInstance): string[] => [
  ...new Set(
    text(c.card?.keywords)
      .split('.')
      .map((k) => k.trim())
      .filter(Boolean),
  ),
];

export const printedCostOf = (c: CardInstance): number => {
  const cost = Number.parseInt(String(c.card?.cost ?? ''), 10);
  return Number.isFinite(cost) ? cost : 0;
};

export const viewCardOf = (c: CardInstance): ViewCard => ({
  id: c.id,
  // A row with no name, as a test's invented card may have, has the title ''.
  title: c.card ? cardTitleOf(cardDisplayName(c.card) ?? '') : '',
  // The card title alone, which a card names (#1974): "remus" for Remus, Watch Post.
  cardTitle: c.card ? rowCardTitleOf(c.card) : '',
  type: text(c.card?.type),
  cost: printedCostOf(c),
  // The kept affiliation in place (#2025): every reader of the view reads the affiliation of a card in play here.
  row: inPlayRowOf(c),
  placedOn: (c.placedOn ?? []).map((p) => placedViewCardOf(p, NO_CORE)),
  ...(c.named ? { named: c.named } : {}),
  ...(c.named && c.namedTurn !== undefined ? { namedTurn: c.namedTurn } : {}),
  ...(c.notInPlay ? { notInPlay: true as const } : {}),
  ...(c.placedTurn !== undefined ? { placedTurn: c.placedTurn } : {}),
});

// No core, for a card the view builds with no table.
const NO_CORE: Pick<TableState, 'core'> = { core: [] };

// A card placed on another (#2738): a ship on a core card keeps its crew, which the view does not read there, so it
// says whether the ship is staffed, "your staffed ship" on {Engage Cloak}, with the core's staffing changes (#3271).
const placedViewCardOf = (c: CardInstance, table: Pick<TableState, 'core'>): ViewCard => ({
  ...viewCardOf(c),
  ...(c.crew?.length && isStaffed(c, table) ? { staffed: true as const } : {}),
});

// A card of the core, the ships placed on it staffed as the core changes their requirements (#3271).
const coreViewCardOf = (c: CardInstance, table: Pick<TableState, 'core'>): ViewCard => ({
  ...viewCardOf(c),
  placedOn: (c.placedOn ?? []).map((p) => placedViewCardOf(p, table)),
});

const pileCardOf = (c: CardInstance): ViewPileCard => ({ ...viewCardOf(c), ...(c.removedFromGame ? { removedFromGame: true } : {}) });

/**
 * A card of an away team, a crew or a ship row with a row; a card with no row is left out. A personnel's icons are
 * after the icon changes of the core (#2570, Condition Red) and of its ship (#2840), in its traits and its row alike, so every reader of the
 * view (`traitTest`, `hasIcon`, the cost facts, the bot's rows) sees them. The instance's `card` stays printed.
 */
function tableCardOf(c: CardInstance, missionIndex: number, shipId: string | undefined, icons: readonly IconChange[]): ViewTableCard[] {
  if (!c.card) return [];
  const card: ViewTableCard = {
    ...partnerTraitsOf(inPlayRowOf(c)),
    ...viewCardOf(c),
    unique: text(c.card.unique) === 'y',
    stopped: !!c.stopped,
    missionIndex,
    ...(shipId !== undefined ? { shipId } : {}),
    // `ownerOf` of `playRules.ts`, which imports this module: a card with no owner field is the player's (#2461).
    ...((c.owner ?? 'player') !== 'player' ? { notOwned: true as const } : {}),
  };
  if (!icons.length || card.type !== 'personnel') return [card];
  const changed = withIconChanges(card, icons);
  return [{ ...card, icons: changed, row: iconsRowOf(card.row, changed) }];
}

// A row with `icons`, lowercased as every reader of a row's icons reads them, or the row itself when they are its own.
function iconsRowOf(row: any, icons: readonly string[]): any {
  const printed = text(row?.icons).match(/\[[a-z0-9]+\]/g) ?? [];
  if (printed.length === icons.length && printed.every((i, k) => i === icons[k])) return row;
  return { ...row, icons: icons.join('') };
}

/**
 * The row of a personnel in play with the icons the core's cards (#2570) and the ship it is aboard (#2840) change:
 * `inPlayRowOf`, then the icon changes. A reader of a `CardInstance` in play that builds a bot row calls it in place of `inPlayRowOf`.
 */
export function personnelRowInPlay(c: CardInstance, table: Pick<TableState, 'core' | 'missions'>): CardInstance['card'] {
  const ship = table.missions.flatMap((m) => m.ships).find((s) => s.crew?.some((p) => p.id === c.id));
  const icons = [...iconChangesOfCore(table.core.map((k) => k.card)), ...(ship ? crewIconChangesOf(ship) : [])];
  return icons.length ? (tableCardOf(c, -1, undefined, icons)[0]?.row ?? inPlayRowOf(c)) : inPlayRowOf(c);
}

/**
 * A card as the modifier evaluators read it (#1887): its view card, with its crew for a ship, so a card off the
 * table, a ship in the hand with no slot, still has one. The evaluators read a card of the table from the view.
 */
export const modifierCardOf = (c: CardInstance): ViewCard & { crew: ViewTableCard[] } => ({
  ...viewCardOf(c),
  crew: (c.crew ?? []).flatMap((p) => tableCardOf(p, -1, c.id, [])),
});

// The icon changes an unstopped ship gives its crew (#2840, Rokassa Tampering Vessel).
const crewIconChangesOf = (ship: CardInstance): IconChange[] =>
  ship.card && !ship.stopped
    ? iconChangesOfShip(
        ship.card,
        (ship.crew ?? []).flatMap((p) =>
          p.card && !p.stopped && text(p.card.type) === 'personnel' ? [rowAboard(p.card, inPlayRowOf(ship))] : [],
        ),
      )
    : [];

/** The card `p` aboard `ship` with its row as `rowAboard` reads it (#3091), a stopped one's as printed. */
export const cardAboard = (p: CardInstance, ship: CardInstance): CardInstance => {
  const card = p.card && !p.stopped ? rowAboard(p.card, inPlayRowOf(ship)) : p.card;
  return card === p.card ? p : { ...p, card };
};

const shipOf = (c: CardInstance, missionIndex: number, icons: readonly IconChange[], table: Pick<TableState, 'core'>): ViewShip[] => {
  const crewIcons = [...icons, ...crewIconChangesOf(c)];
  return tableCardOf(c, missionIndex, undefined, icons).map((ship) => ({
    ...ship,
    ...(c.crew?.length && isStaffed(c, table) ? { staffed: true as const } : {}),
    crew: (c.crew ?? []).flatMap((p) => tableCardOf(cardAboard(p, c), missionIndex, c.id, crewIcons)),
  }));
};

function missionOf(
  slot: MissionSlot,
  index: number,
  requirements: string,
  icons: readonly IconChange[],
  table: Pick<TableState, 'core'>,
): ViewMission {
  const card = slot.mission?.card;
  const points = Number.parseInt(String(card?.points ?? ''), 10);
  return {
    index,
    empty: !card,
    completed: slot.completed === true,
    flipped: slot.mission?.flipped === true,
    card: slot.mission ? viewCardOf(slot.mission) : null,
    name: card ? (cardDisplayName(card) ?? '') : '',
    cardTitle: card ? rowCardTitleOf(card) : '',
    requirements: card ? requirements : '',
    points: Number.isFinite(points) ? points : 0,
    type: text(card?.missiontype).charAt(0),
    icons: iconsOf(text(card?.affiliation).trim()),
    quadrant: text(card?.quadrant),
    span: Number(card?.span) || 0,
    // The Regions in play (#2571): the printed ones and those the cards placed on it give.
    regions: regionsOf(text(slot.mission ? inPlayRowOf(slot.mission)?.keywords : '')),
    // Its keywords (#2877), "Mirror." read "mirror", for a count of the missions of a keyword.
    keywords: text(slot.mission ? inPlayRowOf(slot.mission)?.keywords : '')
      .split('.')
      .map((k) => k.trim())
      .filter(Boolean),
    // A card of the bot's beneath the mission (#2624), an overcome dilemma, is marked as a card of the crews is.
    underMission: slot.underMission.map((c) => ({
      ...viewCardOf(c),
      ...((c.owner ?? 'player') !== 'player' ? { notOwned: true as const } : {}),
    })),
    placedOn: (slot.mission?.placedOn ?? []).map(viewCardOf),
    awayTeam: slot.awayTeam.flatMap((c) => tableCardOf(c, index, undefined, icons)),
    ships: slot.ships.flatMap((c) => shipOf(c, index, icons, table)),
  };
}

const eventOf = (c: CardInstance, place: ViewEvent['place'], missionIndex?: number, shipId?: string): ViewEvent[] =>
  text(c.card?.type) === 'event'
    ? [
        {
          ...viewCardOf(c),
          keywords: keywordsOf(c),
          place,
          ...(missionIndex !== undefined ? { missionIndex } : {}),
          ...(shipId !== undefined ? { shipId } : {}),
        },
      ]
    : [];

/**
 * The events the player commands (#1749): the core's, then those
 * placed on the mission cards and the ships of every slot. Not the brig, and not an event placed on a core card.
 */
const eventsOf = (table: Pick<TableState, 'core' | 'missions'>): ViewEvent[] => [
  ...table.core.flatMap((c) => eventOf(c, 'core')),
  ...table.missions.flatMap((s, i) => [
    ...(s.mission?.placedOn ?? []).flatMap((c) => eventOf(c, 'missionCard', i)),
    ...s.ships.flatMap((ship) => (ship.placedOn ?? []).flatMap((c) => eventOf(c, 'ship', i, ship.id))),
  ]),
];

/**
 * What a table view is built from (#1878): the slots, the core, the hand, the discard pile and the brig, the rest of
 * a `TableState` optional, and of the attempt the fields the view reads. The range and attribute readers take such a part
 * of the table.
 */
export type TableViewInput = Pick<TableState, 'missions' | 'core' | 'hand' | 'discard' | 'brig'> &
  Partial<
    Pick<
      TableState,
      | 'drawDeck'
      | 'dilemmaPile'
      | 'score'
      | 'turn'
      | 'segment'
      | 'opponent'
      | 'botPile'
      | 'rangeUsed'
      | 'spanOnce'
      | 'turnTimed'
      | 'completions'
      | 'effect'
    >
  > & { attempt?: Pick<Attempt, 'missionIndex' | 'shipId' | 'timed' | 'began' | 'beganBeneath'> | null };

/** The table view of a part of the table: the piles it lacks are empty, its turn 1 in play and draw, its score 0. */
export function tableViewOfInput(table: TableViewInput, pending: PendingDiscount[] = [], plays: CostTurnPlay[] = []): TableView {
  // The requirements as the cards in play change them (#1828, Crescent Nebula), as the bot reads them.
  // A card of the core with a requirement row adds its recorded choice (#1837, Renewal Scroll).
  const inCore = { core: table.core ?? [] };
  const core = inCore.core.map((c) => coreViewCardOf(c, inCore));
  const requirements = requirementTextsOf(
    table.missions.map((m) => m.mission?.card),
    core,
  );
  // The icon changes of the core (#2570), applied to each personnel in play as the view builds it.
  const icons = iconChangesOfCore((table.core ?? []).map((c) => c.card));
  const involved = involvedInProgressOf({ effect: table.effect, missions: table.missions });
  const view: TableView = {
    missions: table.missions.map((slot, i) => missionOf(slot, i, text(requirements[i]), icons, inCore)),
    core,
    hand: (table.hand ?? []).map(pileCardOf),
    discard: (table.discard ?? []).map(pileCardOf),
    drawDeck: (table.drawDeck ?? []).map(pileCardOf),
    dilemmaPile: (table.dilemmaPile ?? []).map(pileCardOf),
    dilemmaPileIsBot: table.opponent === 'bot',
    brig: (table.brig ?? []).map(viewCardOf),
    events: eventsOf({ core: table.core ?? [], missions: table.missions }),
    score: table.score ?? 0,
    turn: table.turn ?? 1,
    segment: table.segment ?? 'playAndDraw',
    rangeUsed: table.rangeUsed ?? {},
    ...(table.spanOnce?.length ? { spanOnce: table.spanOnce } : {}),
    ...(table.botPile ? { botPile: table.botPile } : {}),
    // The missions completed this game, in order (#2968), as the reducer keeps them.
    ...(table.completions?.length ? { completions: table.completions } : {}),
    // The changes an ability made for the rest of the attempt (#1835), then those until the end of the turn (#2398).
    ...(table.attempt?.timed?.length || table.turnTimed?.length
      ? { timed: [...(table.attempt?.timed ?? []), ...(table.turnTimed ?? [])] }
      : {}),
    ...(table.attempt
      ? {
          attempt: {
            missionIndex: table.attempt.missionIndex,
            ...(table.attempt.shipId ? { shipId: table.attempt.shipId } : {}),
            ...(typeof table.attempt.began === 'number' ? { began: table.attempt.began } : {}),
            ...(typeof table.attempt.beganBeneath === 'number' ? { beganBeneath: table.attempt.beganBeneath } : {}),
          },
        }
      : {}),
    // The cards of the combat and the engagement in progress (#3066), apart.
    ...(involved.combat ? { inCombat: involved.combat } : {}),
    ...(involved.engagement ? { inEngagement: involved.engagement } : {}),
    plays,
    pending,
  };
  // The current points of each mission (#2926): its printed points and the changes of the missions' `points` rows, read
  // on the view with the printed points.
  const changes = view.missions.map((m) => pointsChangeOf(view, m));
  const pointed = changes.some((n) => n !== 0)
    ? { ...view, missions: view.missions.map((m, i) => ({ ...m, points: m.points + changes[i] })) }
    : view;
  // The personnel that may use some cards as if in combat during the attempt (#3272), read on the view as it stands.
  const asIf = asIfInCombatOf(pointed);
  return asIf.length ? { ...pointed, asIfInCombat: asIf } : pointed;
}

/**
 * The current points of each mission whose points differ from the printed ones (#2926), by slot: the view's `points`,
 * for the mission row's point box. Empty when no card changes any.
 */
export function missionPointsOnTableOf(table: TableViewInput): Record<number, number> {
  const out: Record<number, number> = {};
  for (const m of tableViewOfInput(table).missions) {
    const printed = Number.parseInt(String(table.missions[m.index]?.mission?.card?.points ?? ''), 10);
    if (!m.empty && m.points !== (Number.isFinite(printed) ? printed : 0)) out[m.index] = m.points;
  }
  return out;
}

const facedOf = (row: NonNullable<CardInstance['card']>): FacedDilemma => ({
  title: cardTitleOf(String(row.originalName)),
  cost: Number(row.cost) || 0,
  consume: isConsume(row),
});

export function tableViewOf(table: TableState, pending: PendingDiscount[] = [], plays: CostTurnPlay[] = []): TableView {
  const view = tableViewOfInput(table, pending, plays);
  const faced = table.attempt && facedDilemmaOf(table);
  return faced?.card && view.attempt ? { ...view, attempt: { ...view.attempt, faced: facedOf(faced.card) } } : view;
}

/**
 * What the range, span and attribute models read (#1878): the table view, and the card instances of its slots by
 * id (the mission cards, the away teams, the ships, the crews and the core), so a model handed a view entry gets
 * its `CardInstance`. `awayTeam` gives a slot's away team as instances.
 * It belongs to the practice table; `TableView` holds no practice-table type.
 */
export interface TableRead {
  view: TableView;
  instance: (id: string) => CardInstance | undefined;
  awayTeam: (missionIndex: number) => CardInstance[];
}

/** The reader of `table`, its view built once. */
export function tableReadOf(table: TableViewInput): TableRead {
  const byId = new Map<string, CardInstance>();
  const add = (c: CardInstance) => {
    if (!byId.has(c.id)) byId.set(c.id, c);
  };
  for (const slot of table.missions) {
    if (slot.mission) add(slot.mission);
    slot.awayTeam.forEach(add);
    for (const ship of slot.ships) {
      add(ship);
      (ship.crew ?? []).forEach(add);
    }
  }
  (table.core ?? []).forEach(add);
  return {
    view: tableViewOfInput(table),
    instance: (id) => byId.get(id),
    awayTeam: (i) => table.missions[i]?.awayTeam ?? [],
  };
}

/**
 * The personnel the player commands, stopped ones too, as instances (#1878): `personnel` of the view with
 * `unstopped: false`, in its order, every away team and then each crew, slot by slot; never the brig.
 */
export function commandedPersonnel(missions: MissionSlot[]): CardInstance[] {
  const read = tableReadOf({ missions, core: [], hand: [], discard: [], brig: [] });
  return personnel(read.view, { unstopped: false }).flatMap((p) => read.instance(p.id) ?? []);
}
