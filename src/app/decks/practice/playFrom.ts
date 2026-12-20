// The cards the player may play as if from the hand (#2517, part 2 of #2433): the hand, then the interrupts a
// `playFrom` permission row of a core card opens, Watch Dog's "While your personnel is facing a dilemma, you may play
// interrupts on this event as if they were in hand." A row opens the cards placed on its source while the span its
// ability opens `during` holds (`spansOf`) and its condition holds. A row of `placedOnCore` opens its own card instead,
// while it stands on a core card of the title `onTitle` (#2518, part 3 of #2433): Lustful Distraction's "While you have
// no cards in hand, you may play this interrupt from on your {Watch Dog}." Each row opens a source of its own, so
// Lustful Distraction on Watch Dog is open with an empty hand outside the facing-a-dilemma span too. The offers of an
// interrupt read this source in place of the hand: the orders (`orderCardsOf`), the trigger offers of `source: 'hand'`
// (`sourcesOf`) and the attempt abilities of `source: 'hand'` (`attemptAbilitiesOf`). Each use plays the card from where
// it stands (`playedFromOf`). The hand stays the hand: a cost or a pick "from hand", and a count of the hand, never see
// these cards.
//
// It imports no React.

import { cardDisplayName } from '../../../lib/cardCount';
import { cardTitleOf } from '../../../lib/cardTitle';
import { abilityRowsOf } from '../../../lib/cards';
import type { Span } from '../../../lib/cards/model';
import { rowTitleKey } from '../../../lib/modifiers/words';
import type { ModifierRow } from '../../../lib/modifiers';
import { spanHolds, spansOf } from './timing';
import { tableViewOf } from './tableView';
import type { CardInstance, TableState } from './tableReducer';

/** A card the player may play as if from the hand, with the card it is placed on, when it is not in the hand. */
export interface AsIfInHand {
  instance: CardInstance;
  on?: CardInstance;
}

// The `playFrom` rows, each with the span of its ability's opener.
const PLAY_FROM_ROWS: readonly { row: ModifierRow; during?: Span }[] = abilityRowsOf('modifier').flatMap(({ row, ability }) =>
  row.changes.playFrom === 'allow'
    ? [{ row: row as ModifierRow, ...('during' in ability.opens && ability.opens.during ? { during: ability.opens.during } : {}) }]
    : [],
);

const isInterrupt = (c: CardInstance): boolean => String(c.card?.type ?? '').toLowerCase() === 'interrupt';

/**
 * The hand, in hand order, then each interrupt placed on a core card whose `playFrom` row is open now, or whose own
 * `placedOnCore` row is open now, in core order.
 * A hand card comes first, so an offer of a title with a copy in the hand plays that copy.
 */
export function asIfInHandOf(table: TableState): AsIfInHand[] {
  const out: AsIfInHand[] = table.hand.map((instance) => ({ instance }));
  if (!PLAY_FROM_ROWS.length) return out;
  let spans: ReturnType<typeof spansOf> | null = null;
  let view: ReturnType<typeof tableViewOf> | null = null;
  for (const host of table.core) {
    if (!host.card || !host.placedOn?.length) continue;
    const key = rowTitleKey(host.card);
    const holds = ({ row, during }: (typeof PLAY_FROM_ROWS)[number]) =>
      spanHolds((spans ??= spansOf(table)), during) && (!row.condition || row.condition.holds((view ??= tableViewOf(table))));
    const hostOpen = PLAY_FROM_ROWS.some(
      (r) => r.row.title.toLowerCase() === key && r.row.source === 'core' && r.row.target === 'placedOn' && holds(r),
    );
    for (const instance of host.placedOn) {
      if (!isInterrupt(instance)) continue;
      const own = rowTitleKey(instance.card);
      const selfOpen = () =>
        PLAY_FROM_ROWS.some(
          (r) =>
            r.row.title.toLowerCase() === own &&
            r.row.source === 'placedOnCore' &&
            r.row.target === 'self' &&
            (!r.row.onTitle || cardTitleOf(r.row.onTitle).toLowerCase() === key) &&
            holds(r),
        );
      if (hostOpen || selfOpen()) out.push({ instance, on: host });
    }
  }
  return out;
}

/** Where a card is played from: the hand, or on the card `host`, named `hostName`. */
export type PlayedFrom = { from: 'hand' } | { from: 'on'; host: CardInstance; hostName: string };

/**
 * Where the card `id` would be played from on `table`: `{ from: 'hand' }`, `{ from: 'on', host }` for a card a
 * `playFrom` row opens (#2517), or null when the player may not play it as if from the hand there.
 */
export function playedFromOf(table: TableState, id: string): PlayedFrom | null {
  const found = asIfInHandOf(table).find((c) => c.instance.id === id);
  if (!found) return null;
  if (!found.on) return { from: 'hand' };
  return { from: 'on', host: found.on, hostName: found.on.card ? cardDisplayName(found.on.card) : '' };
}

/**
 * Where a use plays the card `id` from (#2517): where it stood on `before`, the table of the offer, while it still
 * stands there on `after`, the table its cost left; null when it stood in neither place, or a cost moved it.
 */
export function stillPlayedFrom(before: TableState, after: TableState, id: string): PlayedFrom | null {
  const was = playedFromOf(before, id);
  const is = playedFromOf(after, id);
  if (!was || !is || was.from !== is.from) return null;
  return was.from === 'on' && is.from === 'on' && was.host.id !== is.host.id ? null : is;
}
