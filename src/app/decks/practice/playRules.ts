// The play rules the table checks and warns about (#1821): uniqueness, and "(limit one per mission)" and
// "(limit one per ship)"; and the permissions of the modifier rows (#1916): a play requirement ("To play this event,
// you must command three [Bor] personnel") and "You cannot spend counters to draw cards". The table enforces neither: a move that breaks one still lands, and the page
// stamps the warnings on the action (`withShuffleOrders` in `game/withShuffleOrders.ts`) only while the setting "Check
// uniqueness and limits" is on, so the reducer reads no storage.
import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf } from '../../../lib/cardTitle';
import { forbiddenBy, modifierRowsOf } from '../../../lib/modifiers';
import { rowTitleKey } from '../../../lib/modifiers/words';
import { titleMatches } from '../../../lib/playPlaces';
import { inPlay } from '../../../lib/tableView';
import { findInstanceAnywhere, type CardInstance, type MoveTarget, type Side, type TableState, type TableZone } from './tableReducer';
import { tableViewOf } from './tableView';

export type RuleWarning =
  | { rule: 'unique'; title: string }
  | { rule: 'limitPerMission'; title: string; place: string }
  | { rule: 'limitPerShip'; title: string; place: string }
  // The words of the failed condition of a play requirement, or of the forbidden spend (#1916).
  | { rule: 'playRequirement'; title: string; condition: string }
  | { rule: 'spendToDraw'; title: string; condition: string }
  // The words of a play place's rule, or of an attempt's (#1917).
  | { rule: 'playPlace'; title: string; condition: string }
  | { rule: 'attempt'; title: string; condition: string }
  // The words of a card placed on a ship that forbids its move to a different mission (#3283, Chaotic Space).
  | { rule: 'move'; title: string; condition: string };

/** The words of "You cannot spend counters to draw cards" (Rule of Acquisition #6), as its warning reads them. */
export const SPEND_TO_DRAW_WORDS = 'you cannot spend counters to draw cards';

// The title two cards share when they are one card for uniqueness and the limits (#1944): rulebook,
// "Uniqueness", p. 13, "Two cards represent the same thing if they have the same card title, even if their
// subtitles are different." So "Julian Bashir Medical Staffer" and "Julian Bashir Rebel Captain" conflict, and
// so do "Data" and "Data *VP". The key is the card data's `title` (the `Title` column from
// `data/card_titles.tsv`, #1971); a row without it, such as one of a game saved before #1971, falls back to
// its name less the version suffix.
const titleKey = (card: any): string =>
  card?.title ? String(card.title).toLowerCase() : cardTitleOf(cardDisplayName(card ?? {}) ?? '').toLowerCase();

// The printed card title alone, with the same fallback, which the uniqueness and limit warnings name.
const cardTitleAlone = (card: any): string => card?.originalTitle || titleOf(card);

const titleOf = (card: any): string => cardTitleOf(cardDisplayName(card ?? {}) ?? '');

export const isUniqueCard = (card: any): boolean => String(card?.unique ?? '').toLowerCase() === 'y';

const LIMIT_PER_MISSION = '(limit one per mission)';
const LIMIT_PER_SHIP = '(limit one per ship)';

const gametextOf = (card: any): string => String(card?.gametext ?? '').toLowerCase();

export const limitsOnePerMission = (card: any): boolean => gametextOf(card).includes(LIMIT_PER_MISSION);
export const limitsOnePerShip = (card: any): boolean => gametextOf(card).includes(LIMIT_PER_SHIP);

// Every card the player has in play, as `inPlay` of the table view reads it (#1877): never the brig, "You do not
// command a personnel in your brig" (Other Important Rules › Brig and Captives, p. 14).
export const inPlayCards = (table: TableState): CardInstance[] =>
  inPlay(tableViewOf(table)).flatMap((c) => findInstanceAnywhere(table, c.id)?.instance ?? []);

/**
 * Who owns the card (#2449): its `owner`, the player when absent. "You remain the owner of a card for the entire game,
 * even if an opponent takes command of that card" (Play and Draw Cards › Important Game Terms, p. 9), wherever it is.
 */
export const ownerOf = (card: CardInstance): Side => card.owner ?? 'player';

/**
 * Who commands the card `id` (#2449), none outside play: "You command each card you have in play. You do not command
 * cards which are in your deck, dilemma pile, hand, or discard pile" (Play and Draw Cards › Important Game Terms, p.
 * 9), and "You do not command a personnel in your brig" (Other Important Rules › Brig and Captives, p. 14). In play
 * (`inPlayCards`), its `commander`, or else its owner. A card in the bot's commanded cards (#2450) is outside the
 * player's play but the bot commands it: "It is possible for an opponent to take command of one of your cards" (p. 9).
 * The only reader of `commander`.
 */
export function commanderOf(table: TableState, id: string): Side | null {
  if ((table.botCommanded ?? []).some((c) => c.id === id)) return 'bot';
  const card = inPlayCards(table).find((c) => c.id === id);
  return card ? commanderInPlayOf(card) : null;
}

/** Who commands `card`, which the caller knows is in play (`commanderOf`): its `commander`, or else its owner. */
export const commanderInPlayOf = (card: CardInstance): Side => card.commander ?? ownerOf(card);

/**
 * Whether `card`, in play, may lose command to a cause that `causeOwner` owns (#2448): no `loseCommand` row of its
 * definition refuses that cause. They're Still Coming Through!'s "Cards you own cannot make you lose command of this
 * event" refuses a cause its commander owns. Every take of command asks it.
 */
export function mayLoseCommandTo(card: CardInstance, causeOwner: Side): boolean {
  return !modifierRowsOf(rowTitleKey(card.card)).some(
    (r) => r.source === 'core' && r.changes.loseCommand === 'forbid' && (r.refuses !== 'owned' || causeOwner === commanderInPlayOf(card)),
  );
}

// The mission slot a card lands at: an away team, a ship row, a crew, or placed on a mission card or a ship there. The
// core, the hand and every other zone are at no slot.
function slotOfZone(table: TableState, zone: TableZone | MoveTarget): number | null {
  if (typeof zone === 'string') return null;
  if (zone.zone === 'missionPile' || zone.zone === 'shipRow') return zone.missionIndex;
  const shipId = zone.zone === 'crew' ? zone.shipId : zone.zone === 'on' ? zone.targetId : null;
  if (shipId === null) return null;
  const i = table.missions.findIndex((s) => s.mission?.id === shipId || s.ships.some((ship) => ship.id === shipId));
  return i >= 0 ? i : null;
}

// The card a placement lands on, for the limits: a mission card or a ship, by its name.
function placedOnTarget(table: TableState, zone: TableZone | MoveTarget): { kind: 'mission' | 'ship'; card: CardInstance } | null {
  if (typeof zone === 'string' || zone.zone !== 'on') return null;
  const mission = table.missions.find((slot) => slot.mission?.id === zone.targetId)?.mission;
  if (mission) return { kind: 'mission', card: mission };
  const ship = table.missions.flatMap((slot) => slot.ships).find((s) => s.id === zone.targetId);
  return ship ? { kind: 'ship', card: ship } : null;
}

/**
 * The rules a move of `instance` to `landed` breaks, read from `table` before the move. `play` is whether
 * the move is a play (a charged move, #1606): only a play checks uniqueness, against the other cards in
 * play of the same title. A placement on a mission card or a ship, played or not (a dilemma by hand or by
 * the bot's Resolve too), checks its limit against the cards already on that card. A card is never
 * compared with itself, so a move within the table that keeps it on its card warns of nothing.
 */
export function ruleWarningsOf(table: TableState, instance: CardInstance, landed: TableZone | MoveTarget, play: boolean): RuleWarning[] {
  const warnings: RuleWarning[] = [];
  const key = titleKey(instance.card);
  const title = titleOf(instance.card);
  const view = tableViewOf(table);
  if (play && isUniqueCard(instance.card) && inPlay(view).some((c) => c.id !== instance.id && titleKey(c.row) === key)) {
    warnings.push({ rule: 'unique', title: cardTitleAlone(instance.card) });
  }
  // A play requirement (#1916): each `play` row of the card whose condition fails on the table before the move.
  if (play) {
    for (const r of forbiddenBy(view, instance.card, 'played', 'play')) {
      warnings.push({ rule: 'playRequirement', title, condition: r.condition?.text(view) ?? '' });
    }
  }
  // A play place (#1917): a play of a card that "may (and must) play to" a mission, landed at a slot whose mission is
  // not that one.
  if (play) {
    const slot = slotOfZone(table, landed);
    for (const r of modifierRowsOf(rowTitleKey(instance.card))) {
      if (r.source !== 'played' || r.changes.playPlace !== 'forbid' || !r.playTo) continue;
      if (slot !== null && titleMatches(table.missions[slot]?.mission?.card ?? null, r.playTo)) continue;
      warnings.push({ rule: 'playPlace', title, condition: r.words ?? '' });
    }
  }
  // A ship's move, or placement, at a different mission (#3283): each card placed on it whose row forbids that. A move
  // within its mission, or out of play, is at no different mission.
  const from = table.missions.findIndex((s) => s.ships.some((ship) => ship.id === instance.id));
  const to = slotOfZone(table, landed);
  if (from >= 0 && to !== null && to !== from) {
    for (const placed of instance.placedOn ?? []) {
      for (const r of forbiddenBy(view, placed.card, 'placedOnShip', 'move')) {
        warnings.push({ rule: 'move', title: titleOf(placed.card), condition: r.condition?.text(view) || r.words || '' });
      }
    }
  }
  const target = placedOnTarget(table, landed);
  if (target) {
    const limited = target.kind === 'mission' ? limitsOnePerMission(instance.card) : limitsOnePerShip(instance.card);
    const held = (target.card.placedOn ?? []).some((c) => c.id !== instance.id && titleKey(c.card) === key);
    if (limited && held) {
      warnings.push({
        rule: target.kind === 'mission' ? 'limitPerMission' : 'limitPerShip',
        title: cardTitleAlone(instance.card),
        place: cardDisplayName(target.card.card ?? {}),
      });
    }
  }
  return warnings;
}

/**
 * The rules a charged draw from the draw deck breaks (#1916): one warning for each title in the core whose row forbids
 * a spend of counters to draw, each title once. The page asks it only for a charged draw, so Draw 7 never warns.
 */
export function drawWarningsOf(table: TableState): RuleWarning[] {
  const view = tableViewOf(table);
  const titles = new Set<string>();
  for (const c of view.core) if (forbiddenBy(view, c.row, 'core', 'spendToDraw').length) titles.add(c.title);
  return [...titles].map((title) => ({ rule: 'spendToDraw', title, condition: SPEND_TO_DRAW_WORDS }));
}

export function ruleWarningText(warning: RuleWarning): string {
  switch (warning.rule) {
    case 'unique':
      return `Unique: ${warning.title} is already in play`;
    case 'limitPerMission':
      return `Limit one per mission: ${warning.title} is already on ${warning.place}`;
    case 'limitPerShip':
      return `Limit one per ship: ${warning.title} is already on ${warning.place}`;
    case 'playRequirement':
    case 'spendToDraw':
    case 'playPlace':
    case 'attempt':
    case 'move':
      return `${warning.title}: ${warning.condition}`;
  }
}

/** Whether the text of `warning` starts with the rule's name ("Unique: …"), which an entry's text lowercases. */
export const ruleNamedFirst = (warning: RuleWarning): boolean =>
  warning.rule === 'unique' || warning.rule === 'limitPerMission' || warning.rule === 'limitPerShip';

// The warnings of a saved entry, with any malformed one left out.
export function isRuleWarning(value: unknown): value is RuleWarning {
  const w = value as RuleWarning | null | undefined;
  if (!w || typeof w.title !== 'string') return false;
  if (w.rule === 'unique') return true;
  if (w.rule === 'playRequirement' || w.rule === 'spendToDraw' || w.rule === 'playPlace' || w.rule === 'attempt' || w.rule === 'move')
    return typeof w.condition === 'string' && w.condition !== '';
  return (w.rule === 'limitPerMission' || w.rule === 'limitPerShip') && typeof w.place === 'string';
}

export const ruleWarningsIn = (value: unknown): RuleWarning[] => (Array.isArray(value) ? value.filter(isRuleWarning) : []);
