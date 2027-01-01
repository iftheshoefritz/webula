// The cards of the hand the player can play at this moment (#2998), which the hand rings (`data-playable`), and for
// each other card a short reason, which the open hand's card button gives as its `title` (#3235); a drag of it shows a
// no entry sign. Each moment of the turn opens its own cards:
//
// | Moment                                         | Playable                                                       |
// |------------------------------------------------|----------------------------------------------------------------|
// | Play and draw: no attempt, nothing resolving,  | Personnel, ships, equipment and events whose charge fits the   |
// | no effect waiting for a choice, no play held   | counters left; an event that resolves at once only while       |
// | for its prevents (#3265)                       | `playTargetEligible` shows the Play target for it.             |
// | The start of the turn: the window holds a      | Only the source card in the hand of such an offer. The next     |
// | `turnStarted` offer (in the stack, and marked  | action ends the rest, and Pass declines the optional ones       |
// | on its card in sight, `triggerMarks.ts`)       | (#3279); a play is not refused, but nothing else rings (#3259). |
// | Orders                                         | The interrupts whose order `availableOrdersOf` offers.         |
// | An attempt, where hand abilities open          | Each interrupt `attemptAbilitiesOf` offers with `source: hand`. |
// | A response window                              | Each card that is the source of a `source: 'hand'` offer of    |
// |                                                | the window (`responseWindowOf(pendingTriggersOf(game))`).      |
//
// The hand is `asIfInHandOf`, so an interrupt a `playFrom` row opens (on Watch Dog) follows the same rules. An offer
// names one copy of a title, so every copy of an offered title is playable.
//
// The charge is the one `withShuffleOrders` stamps on the drop: `moveCharge` with the cost facts of the turn, at each
// place `playPlacesOf` gives the card. A use a table card offers (Delivery Boy) lowers no cost until it is taken, so
// it rings nothing. With "Check uniqueness and limits" on, a card is playable only at a place where its play raises no
// `RuleWarning` (`ruleWarningsOf`); with it off, the warnings count for nothing, as the table then raises none. The
// table never refuses a move: an unringed card still drops where the player puts it.
//
// It composes the functions that decide the drop targets and the offers, and keeps no list of cards of its own. It
// imports no React.

import { moveCharge, resolvesOnPlay, resolvesThenCore, type CostPlace } from '../../../lib/playCost';
import { rowTitleKey } from '../../../lib/modifiers/words';
import type { AttemptAbilityOffer } from './attemptAbilities';
import { costFactsOf } from './costFacts';
import { countersLeftOf, pendingOrderOf, pendingPlayEffectOf, pendingTriggerOf } from './game/pending';
import { pendingDiscountsOf, turnPlaysOf } from './game/record/facts';
import { costDestination } from './game/record/entryFor';
import type { RecordEntry } from './game/record/entries';
import { orderCardsOf } from './orders';
import { asIfInHandOf } from './playFrom';
import { playPlacesOf } from './playPlaces';
import { ruleWarningsOf, ruleWarningText } from './playRules';
import { playTargetEligible } from './playTargetRules';
import type { ResponseWindow } from './responseWindow';
import type { CardInstance, TableState, TableZone } from './tableReducer';

/** Whether a hand card can be played now, and if not, why. */
export type HandPlayable = { playable: true } | { playable: false; reason: string };

const PLAYABLE: HandPlayable = { playable: true };
const not = (reason: string): HandPlayable => ({ playable: false, reason });

const typeOf = (c: CardInstance): string => String(c.card?.type ?? '').toLowerCase();

// The places a personnel, a ship or an equipment may be played to, as zones; null for any other card.
function placeZonesOf(instance: CardInstance, table: TableState): TableZone[] | null {
  const places = playPlacesOf(instance.card, table);
  if (!places) return null;
  return [
    ...[...places.awayTeams].map((missionIndex): TableZone => ({ zone: 'missionPile', missionIndex, pile: 'awayTeam' })),
    ...[...places.shipRows].map((missionIndex): TableZone => ({ zone: 'shipRow', missionIndex })),
    ...[...places.crews].map((shipId): TableZone => ({ zone: 'crew', shipId })),
  ];
}

const costPlaceOf = (zone: TableZone): CostPlace => {
  if (typeof zone === 'string') return zone;
  return zone.zone === 'missionPile' ? zone.pile : zone.zone;
};

/**
 * Each card of `asIfInHandOf(table)`, by instance id, playable now or with the reason it is not. `orderPlayableIds`,
 * `abilityOffers` and `triggerWindow` are the offers the page already shows, so nothing is read twice.
 */
export function handPlayableOf({
  table,
  log,
  resolveEvents,
  checkRules,
  orderPlayableIds,
  abilityOffers,
  triggerWindow,
}: {
  table: TableState;
  log: RecordEntry[];
  resolveEvents: boolean;
  checkRules: boolean;
  orderPlayableIds: ReadonlySet<string>;
  abilityOffers: readonly AttemptAbilityOffer[];
  triggerWindow: ResponseWindow | null;
}): Map<string, HandPlayable> {
  const hand = asIfInHandOf(table);
  const out = new Map<string, HandPlayable>();
  if (!hand.length) return out;
  const titleOfId = (id: string): string | null => {
    const found = hand.find((c) => c.instance.id === id);
    return found ? rowTitleKey(found.instance.card) : null;
  };
  // The titles the hand's offers name: an attempt ability or a response of `source: 'hand'`.
  const offeredTitles = new Set<string>();
  for (const o of abilityOffers) {
    if (o.ability.source !== 'hand') continue;
    const title = titleOfId(o.id);
    if (title) offeredTitles.add(title);
  }
  for (const o of triggerWindow?.offers ?? []) {
    if (o.row.source !== 'hand' || !o.source) continue;
    const title = titleOfId(o.source.id);
    if (title) offeredTitles.add(title);
  }
  const ordered = new Set(orderCardsOf(table).map((o) => o.instance.id));
  // "When your turn begins, you may complete any actions that happen 'at the start of each of your turns.'" (Rulebook
  // v4, Turn Sequence, p. 8): while such an offer stands, only its source card in the hand rings (#3259).
  const turnStarting = (triggerWindow?.offers ?? []).some((o) => o.event?.kind === 'turnStarted');
  // An effect in progress that waits for the player's choice, as the turn button reads it (`useTurnControls`): the
  // download panel of Ceti Alpha V Forge Settlement, say. Nothing but an offer rings until it ends (#3265).
  const effectWaits = !!(pendingPlayEffectOf({ table, log }) || pendingOrderOf({ table, log }) || pendingTriggerOf({ table, log }));

  let facts: ReturnType<typeof costFactsOf> | null = null;
  let left: number | null = null;

  // A play in play and draw at one of `zones`: the first place whose charge fits and, with the setting on, that warns
  // of nothing; else the reason of the first place.
  const playAt = (instance: CardInstance, zones: TableZone[]): HandPlayable => {
    facts ??= costFactsOf(table, pendingDiscountsOf(log, table.turn), turnPlaysOf(log, table.turn));
    left ??= countersLeftOf({ table, log });
    let reason: string | null = null;
    for (const zone of zones) {
      const charge = moveCharge(table.segment, 'hand', costPlaceOf(zone), instance.card, facts, instance.id, costDestination(table, zone));
      const cost = charge?.kind === 'play' ? charge.cost : 0;
      if (cost > left) {
        reason ??= `Not enough counters (cost ${cost}, ${Math.max(0, left)} left)`;
        continue;
      }
      const warning = checkRules ? ruleWarningsOf(table, instance, zone, true)[0] : undefined;
      if (warning) {
        reason ??= ruleWarningText(warning);
        continue;
      }
      return PLAYABLE;
    }
    return not(reason ?? 'No place to play it');
  };

  for (const { instance, on } of hand) {
    const type = typeOf(instance);
    if (orderPlayableIds.has(instance.id) || offeredTitles.has(rowTitleKey(instance.card))) {
      out.set(instance.id, PLAYABLE);
      continue;
    }
    if (turnStarting) {
      out.set(instance.id, not('Start of turn: use or pass its actions first'));
      continue;
    }
    if (type === 'interrupt') {
      if (ordered.has(instance.id)) out.set(instance.id, not(table.segment === 'orders' ? 'Its order cannot be used now' : 'Orders only'));
      else out.set(instance.id, not(table.attempt ? 'No dilemma it answers now' : 'Nothing to respond to'));
      continue;
    }
    if (on || !['personnel', 'ship', 'equipment', 'event'].includes(type)) {
      out.set(instance.id, not('Not played from the hand'));
      continue;
    }
    if (table.segment !== 'playAndDraw') {
      out.set(instance.id, not('Play and draw only'));
      continue;
    }
    if (table.attempt) {
      out.set(instance.id, not('Not during an attempt'));
      continue;
    }
    if (table.resolving.length || effectWaits) {
      out.set(instance.id, not('Something is resolving'));
      continue;
    }
    // The held card is still in the hand while the prevents of its play stand (#2057, `TableState.heldPlay`).
    if (table.heldPlay) {
      out.set(instance.id, not('A play waits for a response'));
      continue;
    }
    if (type === 'event') {
      if (resolvesOnPlay(instance.card) || resolvesThenCore(instance.card)) {
        out.set(
          instance.id,
          playTargetEligible({ resolveEvents, table, group: [instance], fromHand: true })
            ? playAt(instance, ['resolving'])
            : not('Needs "Resolve events automatically"'),
        );
      } else out.set(instance.id, playAt(instance, ['core']));
      continue;
    }
    const zones = placeZonesOf(instance, table);
    out.set(instance.id, playAt(instance, zones ?? ['core']));
  }
  return out;
}
