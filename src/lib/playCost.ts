// The cost of a move on the practice table (#1606): in the play and draw segment a card played
// from the hand costs its printed cost in counters, and a draw from the draw deck costs 1. Before
// the printed cost the classifier asks the cost registry (#1654), whose model of the card's title
// may give its cost or a choice. A download only takes a card into the hand, and its later play
// costs what any play does. A card whose text lets it be played from the discard pile (#1698) costs
// what its model says from there, and every other move out of the discard pile is no play. A card with neither takes the first pending discount of the turn whose test
// it passes (#1656). Every other discount, a "place" and extra counters charge the plain rule.
// It imports no React and no reducer: it takes a plain description of the move, so a later bot can
// ask it too.

import { cardDisplayName } from './cardCount';
import { cardTitleOf } from './cardTitle';
import { CostFacts, CostPlay, CostReveal, CostSource, CostUse, CountedChoice, PendingDiscount } from './costModels/model';
import { coreCostsOf, costModelName, costModelOf, costUsesOf, missionCostsOf, modelCostAt, personnelCostsOf } from './costModels/registry';

// The segment of a turn, as `TurnSegment` in the practice table names it.
export type CostSegment = 'playAndDraw' | 'orders' | 'discard';

// The kind of a place a card can be: a flat zone of the table, the mission row, or one of the
// places on a mission or a ship.
export type CostPlace =
  | 'drawDeck'
  | 'hand'
  | 'discard'
  | 'core'
  | 'brig'
  | 'dilemmaPile'
  | 'dilemmaHand'
  | 'dilemmaStack'
  | 'botBrig'
  | 'botCommanded'
  | 'resolving'
  | 'missions'
  | 'shipRow'
  | 'crew'
  | 'awayTeam'
  | 'underMission'
  | 'on';

// What a move charged: a play of a card at its cost, with the source of a cost the table suggested,
// or a draw at 1. `uses` are the uses the cards on the table offer for the play (#1713), which do not
// change its cost until the player takes one. `reveal` are the cards of the opponent's dilemma pile the
// play reveals (#1738), which go to the bottom of that pile. `discard` are the cards of the player's draw deck
// the play discards from its top (#1744), which go to the discard pile.
export type Charge =
  | { kind: 'play'; cost: number; source?: CostSource; uses?: CostUse[]; reveal?: CostReveal; discard?: CostReveal }
  | { kind: 'draw'; cost: 1 };

// The places on the table a card is played to: a ship row, a ship's crew, a mission's away team,
// the core, on another card, and the resolving zone of an event (#1727).
const PLAY_PLACES: ReadonlySet<CostPlace> = new Set<CostPlace>(['shipRow', 'crew', 'awayTeam', 'core', 'on', 'resolving']);

// Whether `card` is an event that resolves at once when played (#1727): an event whose text has no
// "Plays in …" or "Plays on …" clause, so it stays in no place. Every other card, an interrupt too, is not.
// The card data lowercases the text (`useDataFetching`), so the clause matches in any case (#1729).
export const resolvesOnPlay = (card: { type?: unknown; gametext?: unknown } | null | undefined): boolean =>
  String(card?.type ?? '').toLowerCase() === 'event' && !/\bplays (in|on)\b/i.test(String(card?.gametext ?? ''));

// Whether `card` is an event that plays in the core and has a "When you play this event" clause (#1796): its
// play resolves in the resolving zone, as an event that resolves at once does, and Resolved → Core then puts
// it in the core. A clause that only changes the event's own cost ("When you play this event, it is cost -1 …",
// Thirst for Knowledge; a sentence with "is cost") is the cost registry's, so it does not count. Every other
// core event plays straight into the core.
export const resolvesThenCore = (card: { type?: unknown; gametext?: unknown } | null | undefined): boolean =>
  String(card?.type ?? '').toLowerCase() === 'event' &&
  /\bplays in your core\b/i.test(String(card?.gametext ?? '')) &&
  /\bwhen you play this event\b(?![^.]*\bis cost\b)/i.test(String(card?.gametext ?? ''));

// Whether `card` is an event that removes itself from the game once it resolves (#1730): its text has the
// sentence "Remove this event from the game.", at the start of the text or after the end of another
// sentence. The card data lowercases the text, so the match ignores case and reads the sentence start
// instead: "you may remove this event…" and "At the start of your next turn, remove this event…" are a
// later choice or a condition of an event that stays in play, and do not count.
export const removesItselfFromGame = (card: { type?: unknown; gametext?: unknown } | null | undefined): boolean =>
  String(card?.type ?? '').toLowerCase() === 'event' &&
  /(?:^|[.!?)]\s*)remove this event from the game/i.test(String(card?.gametext ?? ''));

// Where a played card landed (#1702): the mission slot, and the ship whose crew it boards, or the slot
// whose mission card it is placed on (#1752).
export type CostDestination = Pick<CostPlay, 'missionIndex' | 'shipId' | 'onMissionIndex'>;

// The printed cost of a card, the `Cost` column; an empty or missing cost is 0.
export const printedCost = (card: { cost?: unknown } | null | undefined): number => Number(card?.cost) || 0;

// A counted choice from the printed cost `base` (#1695), its `max` clamped to the count where the cost
// reaches 0, so no step changes nothing.
const countedChoiceOf = (choice: CountedChoice, base: number): CountedChoice | undefined =>
  choice.step > 0 ? { ...choice, base, max: Math.max(0, Math.min(choice.max, Math.ceil(base / choice.step))) } : undefined;

// The reason a pending discount gives: "−2 on the next [Fed][DS9] personnel".
const discountReason = (discount: PendingDiscount): string => `−${discount.amount} on the ${discount.label}`;

// A text field of a card row as a lowercased list, split on `separator`: "Temporal. Treaty." or
// "Android/Borg" (#1699).
const listOf = (value: unknown, separator: string): string[] =>
  String(value ?? '')
    .toLowerCase()
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);

// The skills of a card row as lowercased words, the counts dropped: "2 Honor Programming" gives "honor"
// and "programming" (#1752).
export const skillWordsOf = (value: unknown): string[] =>
  String(value ?? '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

// The card of a charge, as `moveCharge` reads it.
type ChargedCard =
  | {
      type?: unknown;
      cost?: unknown;
      name?: unknown;
      originalName?: unknown;
      affiliation?: unknown;
      icons?: unknown;
      keywords?: unknown;
      species?: unknown;
      unique?: unknown;
      skills?: unknown;
      class?: unknown;
    }
  | null
  | undefined;

// The play a model prices: the card's traits, its instance id and where it landed.
export const costPlayOf = (card: ChargedCard, id: string | undefined, destination: CostDestination = {}): CostPlay => ({
  id,
  ...destination,
  type: String(card?.type ?? '').toLowerCase(),
  printed: printedCost(card),
  unique: String(card?.unique ?? '').toLowerCase() === 'y',
  affiliation: String(card?.affiliation ?? '').toLowerCase(),
  icons:
    String(card?.icons ?? '')
      .toLowerCase()
      .match(/\[[a-z0-9]+\]/g) ?? [],
  keywords: listOf(card?.keywords, '.'),
  species: listOf(card?.species, '/'),
  title: card ? cardTitleOf(String(cardDisplayName(card) ?? '')) : '',
  skills: skillWordsOf(card?.skills),
  shipClass: String(card?.class ?? '')
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .trim(),
});

// The charge of a move of `card` from `from` to `to`, the place it landed, or null. With `facts`, a
// card's model gives its cost or its choice, less the first pending discount of `facts` that the card
// passes, when one does (#1699); otherwise the
// first pending discount of `facts` that the card passes takes off its amount; otherwise it costs its
// printed cost. From the discard pile only the card's own model prices the play, with
// `discardPlayCost`, and with no answer the move is no play, unless an effect of the turn lets the card play as if in
// hand (#2912). The cost never goes below 0. `id` is the card's instance id, so a model
// that reads the hand leaves the card itself out. `destination` is the mission slot and the ship the card
// landed in (#1702), and the cards of the core price the play from the hand too (`coreCostsOf`).
// The uses the cards on the table offer for a play from the hand (#1713) join its charge. They change
// no cost until the player takes one.
export function moveCharge(
  segment: CostSegment,
  from: CostPlace,
  to: CostPlace,
  card: ChargedCard,
  facts?: CostFacts,
  id?: string,
  destination: CostDestination = {},
): Charge | null {
  // A play from the discard pile "as if they were in your hand" (#2912, Kortar Slayer of Gods): the charge of the same play
  // from the hand, every cost change of it included, with the play that let the card play named in its source.
  const permission =
    from === 'discard' ? facts?.pending?.find((d) => d.fromDiscardPile && d.applies(costPlayOf(card, id, destination))) : undefined;
  if (permission) {
    const played = moveCharge(segment, 'hand', to, card, facts, id, destination);
    if (played?.kind !== 'play') return played;
    const how = 'played from your discard pile as if in hand';
    return {
      ...played,
      source: {
        ...(played.source ?? { title: permission.title }),
        reason: played.source ? `${played.source.reason}, ${how}` : how,
        asIfInHand: permission.origin,
      },
    };
  }
  const charge = baseCharge(segment, from, to, card, facts, id, destination);
  // A play from the draw deck (#1763) is a play like one from the hand: the cards on the table offer their uses.
  if (charge?.kind !== 'play' || (from !== 'hand' && from !== 'drawDeck') || !facts) return charge;
  const uses = costUsesOf(costPlayOf(card, id, destination), facts);
  return uses.length ? { ...charge, uses } : charge;
}

// The N of the card's Recall (#1764): "Recall: N." in its `Keywords`, else its model's `recall` for these
// facts, else null. `hasRecall` says whether the card can have one at all.
const recallKeywordOf = (card: ChargedCard): number | null => {
  const match = /\brecall:\s*(\d+)/i.exec(String(card?.keywords ?? ''));
  return match ? Number(match[1]) : null;
};
const recallModelOf = (card: ChargedCard) => {
  const name = card ? String(cardDisplayName(card) ?? '') : '';
  return name ? costModelOf(name)?.recall : undefined;
};
export const hasRecall = (card: ChargedCard): boolean => recallKeywordOf(card) !== null || !!recallModelOf(card);
export function recallOf(card: ChargedCard, facts: CostFacts): number | null {
  return recallKeywordOf(card) ?? recallModelOf(card)?.(facts) ?? null;
}

// Whether a move of `card` from `from` to `to` is a Recall play the table refuses (#1764): from the discard
// pile into the resolving zone, of a card that can have Recall but has none on this table (Vidiian Organ
// Bank with fewer than two completed missions). The page drops such a move. A card marked removed from the
// game is never refused, since it never plays.
export function recallRefused(from: CostPlace, to: CostPlace, card: ChargedCard, facts: CostFacts): boolean {
  return from === 'discard' && to === 'resolving' && hasRecall(card) && recallOf(card, facts) === null;
}

function baseCharge(
  segment: CostSegment,
  from: CostPlace,
  to: CostPlace,
  card: ChargedCard,
  facts?: CostFacts,
  id?: string,
  destination: CostDestination = {},
): Charge | null {
  if (segment !== 'playAndDraw' || !['hand', 'discard', 'drawDeck'].includes(from) || !PLAY_PLACES.has(to)) return null;
  const type = String(card?.type ?? '').toLowerCase();
  if (type === 'dilemma') return null;
  const printed = printedCost(card);
  const name = card ? String(cardDisplayName(card) ?? '') : '';
  const model = facts && name ? costModelOf(name) : undefined;
  const play = costPlayOf(card, id, destination);
  // The one play from the draw deck the table charges (#1763): the card a pending discount `fromDrawDeck`
  // names. Every other move out of the draw deck is no play. Such a play prices as one from the hand.
  const discount =
    from === 'hand'
      ? facts?.pending?.find((d) => !d.fromDrawDeck && !d.fromDiscardPile && d.applies(play))
      : from === 'drawDeck'
        ? facts?.pending?.find((d) => d.fromDrawDeck && d.applies(play))
        : undefined;
  if (from === 'drawDeck' && !discount) return null;
  // A Recall play (#1764): from the discard pile into the resolving zone only, at the printed cost + N. A
  // Recall card moved from the discard pile anywhere else is no play.
  if (from === 'discard' && hasRecall(card)) {
    const n = to === 'resolving' && facts ? recallOf(card, facts) : null;
    if (n === null) return null;
    return {
      kind: 'play',
      cost: Math.max(0, printed + n),
      source: { title: cardTitleOf(name), reason: `Recall ${n}, played from your discard pile` },
    };
  }
  const asHand = from === 'hand' || from === 'drawDeck';
  // The card's own cost (#1888): its row of the played card, or its residual `playCost`; from the discard pile,
  // its `discardPlayCost`.
  const suggested =
    !model || !facts
      ? null
      : from === 'discard'
        ? (model.discardPlayCost?.(play, facts) ?? null)
        : modelCostAt(model, 'played', play, facts);
  // Cost changes stack (#1699, #1702): the card's own model, then each card of the core that prices its
  // play from the hand, then each mission of the player's that does (#1752), then each unstopped personnel
  // of the player's that does (#1756), then a pending discount, every change summed. The charge keeps one source, whose
  // title joins the names of the models and whose reason joins their reasons.
  const parts = [
    ...(model && suggested ? [{ title: costModelName(model), cost: suggested }] : []),
    ...(asHand && facts ? coreCostsOf(play, facts) : []),
    ...(asHand && facts ? missionCostsOf(play, facts) : []),
    ...(asHand && facts ? personnelCostsOf(play, facts) : []),
  ];
  if (parts.length > 0) {
    const off = discount?.amount ?? 0;
    const deltas = parts.map((p) => p.cost.cost - printed);
    const total = deltas.reduce((a, b) => a + b, 0) - off;
    // At most one choice, the first part's that offers one; the other changes shift its cost too.
    const chooser = parts.findIndex((p) => p.cost.choice);
    const offered = chooser >= 0 ? parts[chooser].cost.choice : undefined;
    const shift = total - (chooser >= 0 ? deltas[chooser] : 0);
    const choice =
      offered?.step !== undefined
        ? countedChoiceOf(offered, Math.max(0, printed + shift))
        : offered?.cost !== undefined
          ? { ...offered, cost: Math.max(0, offered.cost + shift) }
          : offered;
    const named = parts.length === 1 ? parts[0].cost.reason : parts.map((p) => `${p.title}: ${p.cost.reason}`).join('; ');
    const reason = discount ? `${named}, and ${discount.title}: ${discountReason(discount)}` : named;
    // Only the card's own model reveals, on its play from the hand (#1738).
    const reveal = from === 'hand' && model && suggested?.reveal?.ids.length ? suggested.reveal : undefined;
    // And only the card's own model discards the top of the draw deck, on its play from the hand (#1744).
    const discard = from === 'hand' && model && suggested?.discard?.ids.length ? suggested.discard : undefined;
    return {
      kind: 'play',
      ...(reveal ? { reveal } : {}),
      ...(discard ? { discard } : {}),
      cost: Math.max(0, printed + total),
      source: {
        title: parts.map((p) => p.title).join(', '),
        reason,
        ...(choice ? { choice } : {}),
        ...(discount ? { discount: discount.origin } : {}),
      },
    };
  }
  if (from === 'discard') return null;
  if (discount) {
    return {
      kind: 'play',
      cost: Math.max(0, printed - discount.amount),
      source: { title: discount.title, reason: discountReason(discount), discount: discount.origin },
    };
  }
  return { kind: 'play', cost: printed };
}

// The charge of a draw from `from` into `to`: 1 for a draw from the draw deck into the hand.
export function drawCharge(segment: CostSegment, from: CostPlace, to: CostPlace): Charge | null {
  return segment === 'playAndDraw' && from === 'drawDeck' && to === 'hand' ? { kind: 'draw', cost: 1 } : null;
}
