// What the page fills in before a dispatch (#2219): the random orders of a shuffle, the charges of a play
// or a draw, and the rule warnings, so `gameReducer` and `tableReducer` stay pure.

import {
  cardsAt,
  drawReshuffles,
  shuffledIds,
  findInstanceAnywhere,
  TableAction,
  TableState,
  TableZone,
  tableReducer,
} from '../tableReducer';
import { attemptWarningsOf } from '../attemptRules';
import { drawWarningsOf, ruleWarningsOf } from '../playRules';
import { branchPicksOf, faceExcludedOf, faceHooksOf, faceSelectionChangesOf, revealPicksOf } from '../attempt';
import { CostPlace, drawCharge, moveCharge } from '../../../../lib/playCost';
import { completedMissionSlots, namedDilemmaCopies, orderRandomCandidatesOf } from '../orders';
import { revealedThisWayOf } from './examine';
import { instructionOf } from '../../../../lib/effectSteps';
import {
  dilemmaPreventionOf,
  faceKillCandidatesOf,
  insteadKillCandidatesOf,
  preventableSubjectsOf,
  offerInWindow,
  revealedPreventionOf,
  triggerRandomCandidatesOf,
  attemptRandomCandidatesOf,
  type TriggerOffer,
} from '../triggers';
import { stepIsRandom, stepNeedsPick } from '../../../../lib/costSteps';
import { attemptAbilitiesOfTitle } from '../../../../lib/attemptAbilities';
import { cardDisplayName } from '../../../../lib/cardCount';
import { downloadCopyOf } from '../personnelChoice';
import type { CostSource, CostTurnPlay, PendingDiscount } from '../../../../lib/costModels/model';
import { costFactsOf, slotQuadrantOf, turnPlayOf } from '../costFacts';
import { type RecordEntry, sameTarget } from './record/entries';
import { completionOf, costDestination, tableZoneKey } from './record/entryFor';
import { gameCompletionsOf, pendingDiscountsOf, turnPlaysOf, spendPlayAsIfInHand } from './record/facts';
import type { GameAction } from './state';
import { availableOrdersOf, effectSubjectOf } from './pending';
import { missionSpendOffersOf } from './effectSteps';
import { gameReducer } from './gameReducer';
import { hostUsedOf, playedAffiliationOf } from '../playPlaces';
import { placedTurnEndPicksOf } from '../placedTurnEnd';

// The action with the result of each shuffle in it (#1401): a `shuffle`, the shuffle of a `batch`
// after its moves, and a `drawCard` that `drawReshuffles`. The page calls this before each dispatch,
// with the table it shows, and the reducer applies the order, so it calls no random function. An
// action that already holds its order keeps it.
function withShuffleOrder(table: TableState, action: TableAction): TableAction {
  if (action.type === 'shuffle' && !action.order) return { ...action, order: shuffledIds(cardsAt(table, action.location)) };
  if (action.type === 'drawCard' && !action.order && drawReshuffles(table, action)) {
    return { ...action, order: shuffledIds(table.dilemmaPile) };
  }
  // Let's Try That Again's fresh roll of the revealed top card (#1847), from the table as it stands.
  if (action.type === 'selectAgain' && !action.picks) {
    const picks = revealPicksOf(table, Math.random);
    return picks ? { ...action, picks } : action;
  }
  // A flip that takes a reveal snapshot of a dilemma that selects at random carries that roll (#1594,
  // #1628), so the snapshot keeps it.
  if (action.type === 'flip' && !action.picks) {
    const next = tableReducer(table, action);
    const picks = next.attempt?.revealSnapshot !== table.attempt?.revealSnapshot ? revealPicksOf(next, Math.random) : undefined;
    if (picks) return { ...action, picks };
  }
  return action;
}

// The kind of a place, for the classifier of costs.
const costPlace = (zone: TableZone): CostPlace => {
  if (typeof zone === 'string') return zone;
  return zone.zone === 'missionPile' ? zone.pile : zone.zone;
};

// The action with its charge in it (#1606): a `move` of a card from the hand that landed on the
// table, or from the discard pile where the card's text allows it (#1698), and a `drawCard` from the draw deck, in the play and draw segment, as `moveCharge` and
// `drawCharge` give it. The place a move reads is where the card landed, so a refused move costs
// nothing. The reducer ignores the field and the log reads it. An action that already holds a cost
// keeps it. A move reads the facts of the cost models (#1654) from the table and `turnFacts`, the
// pending discounts of the turn (#1656); a play that uses a discount takes the discount off, so the
// next action of a batch sees it gone. A download makes no play free: it only takes a card into the
// hand. The plays of the turn (#1703) gain each play, so the next action of a batch sees it.
interface TurnFacts {
  pending: PendingDiscount[];
  plays: CostTurnPlay[];
}

const noTurnFacts = (): TurnFacts => ({ pending: [], plays: [] });

const turnFactsOf = (log: RecordEntry[], turn: number): TurnFacts => ({
  pending: pendingDiscountsOf(log, turn),
  plays: turnPlaysOf(log, turn),
});

// A play whose charge reveals cards of the opponent's dilemma pile (#1738) comes back with a move of each
// of them to the bottom of that pile, in pile order, so the play, the reveal and the moves are one batch,
// one entry and one undo. A play whose charge discards the top of the draw deck (#1744) comes back the same
// way with a move of each of those cards to the discard pile, top first.
function withCharge(table: TableState, action: TableAction, turnFacts: TurnFacts): TableAction[] {
  const { pending, plays } = turnFacts;
  if (action.type === 'drawCard' && action.cost === undefined) {
    const charge = drawCharge(table.segment, action.from, action.to);
    if (charge && tableReducer(table, action) !== table) return [{ ...action, cost: charge.cost }];
  }
  if (action.type === 'move' && action.cost === undefined) {
    const found = findInstanceAnywhere(table, action.id);
    const next = found ? tableReducer(table, action) : table;
    const landed = next !== table ? findInstanceAnywhere(next, action.id) : null;
    // A card marked removed from the game (#1730) never plays from the discard pile (#1764).
    const removed = found?.instance.removedFromGame === true && costPlace(found.zone) === 'discard';
    const charge =
      found && landed && !removed
        ? moveCharge(
            table.segment,
            costPlace(found.zone),
            costPlace(landed.zone),
            found.instance.card,
            costFactsOf(table, pending, plays),
            action.id,
            costDestination(next, landed.zone),
          )
        : null;
    if (charge?.kind === 'play')
      plays.push(turnPlayOf(found!.instance.card, slotQuadrantOf(next, costDestination(next, landed!.zone).missionIndex)));
    // The affiliation the play makes the card (#3091): Danara Pel Loving Life's "(She becomes [NA].)".
    const becomes = charge?.kind === 'play' && found ? playedAffiliationOf(found.instance.card, table, landed!.zone) : undefined;
    // The ship whose "You may do this only once each turn." the play uses (#3091, U.S.S. Enterprise-C Temporal Linchpin).
    const usesHost = charge?.kind === 'play' && found ? hostUsedOf(found.instance.card, table, landed!.zone) : undefined;
    const uses = {
      ...(charge?.kind === 'play' && charge.uses?.length ? { costUses: charge.uses } : {}),
      ...(becomes ? { becomes } : {}),
      ...(usesHost ? { usesHost } : {}),
    };
    const revealIds = charge?.kind === 'play' && charge.reveal?.ids.length ? charge.reveal.ids : [];
    const discardIds = charge?.kind === 'play' && charge.discard?.ids.length ? charge.discard.ids : [];
    const reveal = { ...(revealIds.length ? { costReveal: revealIds } : {}), ...(discardIds.length ? { costDiscard: discardIds } : {}) };
    const toBottom: TableAction[] = [
      ...revealIds.map((id): TableAction => ({ type: 'move', id, to: 'dilemmaPile', position: 'bottom' })),
      ...discardIds.map((id): TableAction => ({ type: 'move', id, to: 'discard' })),
    ];
    if (charge?.kind === 'play' && charge.source) {
      const discount = charge.source.discount;
      const usedDiscount = discount ? pending.findIndex((d) => sameTarget(d.origin, discount)) : -1;
      if (usedDiscount >= 0) pending.splice(usedDiscount, 1);
      const permission = charge.source.asIfInHand;
      if (permission) spendPlayAsIfInHand(pending, permission);
      return [{ ...action, cost: charge.cost, costSource: charge.source, ...uses, ...reveal }, ...toBottom];
    }
    if (charge) return [{ ...action, cost: charge.cost, ...uses, ...reveal }, ...toBottom];
  }
  return [action];
}

// The charges of the plays a drop of `moves` would make (#1839), as `withShuffleOrders` stamps them on the drop's
// batch: the same reduce-then-price path, since a cost model reads where the card lands, with the turn's facts read
// fresh from `log`, so nothing the page keeps changes. A shuffle order changes no cost, so none is chosen. A later
// move sees the discount an earlier one used. A move `withCharge` stamps a cost on is a play: `moveCharge` prices
// no draw.
export function dropCharges(
  table: TableState,
  moves: Extract<TableAction, { type: 'move' }>[],
  log: RecordEntry[],
): { id: string; cost: number; source?: CostSource }[] {
  const turnFacts = turnFactsOf(log, table.turn);
  let state = table;
  return moves.flatMap((move) => {
    const chosen = withCharge(state, move, turnFacts);
    state = chosen.reduce(tableReducer, state);
    const [stamped] = chosen;
    return stamped.type === 'move' && typeof stamped.cost === 'number'
      ? [{ id: stamped.id, cost: stamped.cost, source: stamped.costSource }]
      : [];
  });
}

// The play rules each action of `actions` breaks (#1821), stamped on it as `ruleWarnings`, while the setting
// "Check uniqueness and limits" is on: a move that changed its place, read from the table before it, a play
// (a charged move) for uniqueness too, and the placement of a resolved dilemma. The actions run in turn, so
// the second of two copies of a batch sees the first.
function withRuleWarnings(table: TableState, actions: TableAction[]): TableAction[] {
  let state = table;
  return actions.map((a) => {
    let out = a;
    if (a.type === 'move' && a.ruleWarnings === undefined) {
      const found = findInstanceAnywhere(state, a.id);
      const next = found ? tableReducer(state, a) : state;
      const landed = next !== state ? findInstanceAnywhere(next, a.id) : null;
      if (found && landed && tableZoneKey(found.zone) !== tableZoneKey(landed.zone)) {
        const warnings = ruleWarningsOf(state, found.instance, landed.zone, typeof a.cost === 'number');
        if (warnings.length) out = { ...a, ruleWarnings: warnings };
      }
    } else if (a.type === 'drawCard' && a.from === 'drawDeck' && typeof a.cost === 'number' && a.ruleWarnings === undefined) {
      // A charged draw (#1916): a spend of counters to draw, which a card in the core may forbid.
      const warnings = drawWarningsOf(state);
      if (warnings.length) out = { ...a, ruleWarnings: warnings };
    } else if ((a.type === 'startAttempt' || a.type === 'botAttempt') && a.ruleWarnings === undefined && !state.attempt) {
      // The attempt rules (#1917), read from the table before the attempt.
      const warnings = attemptWarningsOf(state, a);
      if (warnings.length) out = { ...a, ruleWarnings: warnings };
    } else if (a.type === 'resolveDilemma' && a.move && a.ruleWarnings === undefined) {
      const found = findInstanceAnywhere(state, a.dilemmaId);
      const warnings = found ? ruleWarningsOf(state, found.instance, a.move.to, false) : [];
      if (warnings.length) out = { ...a, ruleWarnings: warnings };
    }
    state = tableReducer(state, out);
    return out;
  });
}

const withOrderAndCharge = (table: TableState, action: TableAction, turnFacts: TurnFacts, checkRules: boolean): TableAction[] => {
  const chosen = withCharge(table, withShuffleOrder(table, action), turnFacts);
  return checkRules ? withRuleWarnings(table, chosen) : chosen;
};

// `log` is the game's log, for the pending discounts of the turn (#1656). With none, no discount waits.
// `checkRules` is the setting "Check uniqueness and limits" (#1821), off by default: with it off no action carries a warning.
export function withShuffleOrders(table: TableState, action: GameAction, log: RecordEntry[] = [], checkRules = false): GameAction {
  if (
    action.type === 'undo' ||
    action.type === 'redo' ||
    action.type === 'restore' ||
    action.type === 'correctCharge' ||
    action.type === 'adjustCounterLimit' ||
    action.type === 'dismissDiscount' ||
    action.type === 'choosePersonnel' ||
    action.type === 'useCard' ||
    action.type === 'discardForCharge' ||
    action.type === 'cancelResolving' ||
    action.type === 'cancelOrder' ||
    action.type === 'effectSkip' ||
    action.type === 'skipTrigger' ||
    action.type === 'passTriggers'
  ) {
    return action;
  }
  // The missions completed this game, from the log (#2964), stamped on a start so the attempt keeps them: Maxwell
  // Forrest's "if the first mission you completed this game was a space mission".
  if ((action.type === 'startAttempt' || action.type === 'botAttempt') && action.completions === undefined && !table.attempt) {
    return withShuffleOrders(table, { ...action, completions: gameCompletionsOf(log, table) }, log, checkRules);
  }
  // A change of who makes the faced dilemma's selections (#2528, Overrun) takes the reveal's kept roll again under the
  // new mode: the play's order of random selects shifts with it. The selects that stay random keep their roll's place
  // in the new play, and any other is rolled here, so the reducer rolls nothing and an undo restores the old picks.
  if (action.type === 'useAttemptAbility') {
    const rolled = attemptCostRolled(table, action);
    if (rolled !== action) return withShuffleOrders(table, rolled, log, checkRules);
    if (action.revealPicks) return action;
    const before = table.attempt?.revealSnapshot;
    const next = gameReducer({ table, log, undo: [], redo: [] }, action).table;
    if (!before || before.resolved) return action;
    const count = (t: TableState) => faceSelectionChangesOf(t, before.dilemmaId).length;
    if (count(next) <= count(table)) return action;
    // The opponent's choice made random (#2524, Rousing Reminiscence) rolls alone: every select of the dilemma's own
    // text keeps its old pick, so its preview and any applied select stay as they were.
    const random = (t: TableState) => faceSelectionChangesOf(t, before.dilemmaId).includes('botChoiceIsRandom');
    // A personnel excluded from its random selections (#2611, Shrouded in Light) rolls only the picks that named him.
    const excluded = (t: TableState) => faceExcludedOf(t, before.dilemmaId).length;
    // The next selection made by exclusion (#2690, Lying in Wait) takes no pick, and every other select keeps its own.
    const exclusion = (t: TableState) => faceSelectionChangesOf(t, before.dilemmaId).includes('excludeThenBotChooses');
    const keep =
      (random(next) && !random(table)) || excluded(next) > excluded(table) || (exclusion(next) && !exclusion(table))
        ? (before.picks ?? [])
        : undefined;
    const picks = revealPicksOf(next, Math.random, keep);
    return { ...action, revealPicks: picks ?? [] };
  }
  // The stops of the placed dilemmas' 3.g hooks (#2185), rolled before the flip that reveals a bot attempt's dilemma,
  // which applies them before its snapshot, so the roll of the snapshot is made over the group they leave.
  if (action.type === 'flip' && !action.picks && action.hooks === undefined) {
    const next = tableReducer(table, action);
    if (next.attempt?.revealSnapshot && next.attempt.revealSnapshot !== table.attempt?.revealSnapshot) {
      const hooks = faceHooksOf(next, Math.random, revealedPreventionOf({ table: next, log })?.by ?? null);
      if (hooks.length) return withShuffleOrders(table, { ...action, hooks }, log, checkRules);
    }
  }
  if (action.type === 'useOrder') {
    // An order's random cost step (#2604, Improved Scenery's "Discard a random card from hand") carries the card rolled
    // here, so an undo, a redo and a reload pay with the same one.
    if (action.ids || action.picks) return action;
    const order = availableOrdersOf({ table, log }).find((o) => o.instance.id === action.id && o.model.index === action.order);
    const random = order?.model.cost.find(stepIsRandom);
    const candidates = random ? orderRandomCandidatesOf(table, random, action.id) : [];
    return candidates.length ? { ...action, ids: [candidates[Math.floor(Math.random() * candidates.length)]] } : action;
  }
  if (action.type === 'useTrigger') {
    // A cost's random step (#2341), an interrupt's random discard from the hand (#2083, Escape) or Archer IV's random
    // personnel involved (#2196), carries the card rolled here from that step's candidates, so an undo, a redo and a
    // reload pay with the same one.
    const offer = action.ids ? undefined : offerInWindow({ table, log }, action.target);
    const random = offer?.row.useCost?.find(stepIsRandom);
    const candidates = offer && random ? triggerRandomCandidatesOf(table, random, offer.source?.id, offer.event) : [];
    const costRolled = candidates.length ? { ...action, ids: [candidates[Math.floor(Math.random() * candidates.length)]] } : action;
    // Twist of Fate's "randomly select another of your personnel present to be killed instead" (#2617) carries the
    // personnel rolled here among those present with the one the prevent is for, named or the only one it may be.
    const rolled = offer?.row.instead === 'killRandomPresent' && !action.insteadId ? withInsteadKill(table, costRolled, offer) : costRolled;
    // A bot dilemma's end-of-turn clause (#2191) carries the roll of its random selections, as Nanite Attack's kill.
    if (offer?.row.source === 'placedBotDilemma' && offer.source && !action.picks) {
      const picks = placedTurnEndPicksOf(table, offer.source.id, Math.random);
      return picks?.length ? { ...action, picks } : action;
    }
    // A prevent that sends a dilemma to its "if you cannot" branch (#2077) carries the roll of the random select the
    // branch reaches, which the reveal never rolled.
    if (rolled.picks) return rolled;
    // A random stop of a personnel present (#2960, Tolian Soran) carries the roll, so undo, redo and a reload stop the
    // same one.
    if (rolled.roll === undefined && offer?.row.steps.some((s) => s.kind === 'stop' && s.of.kind === 'randomPresent'))
      return { ...rolled, roll: Math.random() };
    // A 3.g response (#2185) rolls its random kill, and the kept roll again over the group it leaves.
    const facing = offer?.event.kind === 'aboutToFaceDilemma' ? offer : undefined;
    if (facing) return withFaceRolls(table, log, rolled, facing);
    // A use that shuffles the dilemma stack before its top card is revealed (#2186, Jean-Luc Picard Bearer of Ill
    // Tidings) carries the order.
    if (!rolled.order && offer?.row.steps.some((s) => s.kind === 'unrevealedDilemma' && s.to === 'shuffleStack')) {
      return { ...rolled, order: shuffledIds(table.dilemmaStack) };
    }
    // A use that shuffles the dilemma pile at once (#2152, Temporal Delineation) carries the order.
    if (
      !rolled.order &&
      offerInWindow({ table, log }, rolled.target)?.row.steps.some((s) => s.kind === 'shuffle' && s.pile === 'dilemmaPile' && !s.may)
    ) {
      return { ...rolled, order: shuffledIds(table.dilemmaPile) };
    }
    const before = table.attempt?.revealSnapshot?.preventedActions?.length ?? 0;
    const next = gameReducer({ table, log, undo: [], redo: [] }, rolled).table;
    // A use that shuffles the draw deck at once (#3069, Elim Garak Cold-Blooded Mastermind's "shuffle this personnel into
    // his owner's deck") carries the order of the deck as the use leaves it, with the cards it places there.
    const row = offerInWindow({ table, log }, rolled.target)?.row;
    if (
      !rolled.order &&
      next.drawDeck !== table.drawDeck &&
      row?.steps.some((s) => s.kind === 'shuffle' && s.pile !== 'dilemmaPile' && !s.may)
    )
      return { ...rolled, order: shuffledIds(next.drawDeck) };
    // A mark that the subject cannot be stopped by dilemmas (#2869, George Primmin naming himself) leaves the pending stop
    // not performed too, so the "if you cannot" branch may follow it.
    const marked = offer?.event.kind === 'aboutTo' && offer.row.steps.some((s) => s.kind === 'forbid');
    if (!marked && (next.attempt?.revealSnapshot?.preventedActions?.length ?? 0) <= before) return rolled;
    const picks = branchPicksOf(next, Math.random, dilemmaPreventionOf({ table: next, log }));
    return picks ? { ...rolled, picks } : rolled;
  }
  if (action.type === 'effectStep') {
    // A stage that shuffles the draw deck (#1863) gets the order of the cards that stay in it.
    const subject = effectSubjectOf({ table, log });
    if (!subject) return action;
    const steps = subject.stage.steps;
    const download = instructionOf(steps, 'download');
    let out = action;
    // Not Easily Avoided's search (#2152) shuffles the dilemma pile less the chosen dilemma, which goes on top.
    if (!action.order && steps[0]?.kind === 'searchDilemmaPile') {
      const chosen = Array.isArray(action.ids) ? action.ids : [];
      return { ...action, order: shuffledIds(table.dilemmaPile.filter((c) => !chosen.includes(c.id))) };
    }
    // A draw of dilemmas (#2657) that reaches a face-up dilemma shuffles the pile: the order covers the pile and the drawn
    // dilemmas, as a return of some of them joins the pile first.
    if (!action.order && steps.some((s) => s.kind === 'draw' && s.from === 'dilemmaPile'))
      return { ...action, order: shuffledIds([...table.dilemmaPile, ...table.dilemmaHand]) };
    // A stage that shuffles the dilemma pile (#2026) gets the order of the cards that stay in it: Krim's take of the named
    // copies (with `removeOne`, the first copy, #2513), and a shuffle after a reveal of the pile's top (#2308, Joachim),
    // less the cards revealed this way that the stage removes from the game. Undo, redo and a reload replay the order the action carries.
    const takesNamed = instructionOf(steps, 'takeNamedDilemmas');
    if (!action.order && (takesNamed || steps.some((s) => s.kind === 'shuffle' && s.pile === 'dilemmaPile'))) {
      const name = typeof action.name === 'string' ? action.name.trim() : '';
      const leaving = new Set(
        (takesNamed
          ? takesNamed.removeChosen
            ? namedDilemmaCopies(table, name).slice(0, action.remove === 'each' ? undefined : action.remove === 'one' ? 1 : 0)
            : takesNamed.removeOne
              ? namedDilemmaCopies(table, name).slice(0, 1)
              : completedMissionSlots(table).length
                ? namedDilemmaCopies(table, name)
                : []
          : revealedThisWayOf(table, steps).removed
        ).map((c) => c.id),
      );
      return { ...action, order: shuffledIds(table.dilemmaPile.filter((c) => !leaving.has(c.id))) };
    }
    // Yelgrun Blunt Negotiator's exchange of the whole hand (#3055) carries the order the hand is shuffled in.
    const exchanged = instructionOf(steps, 'exchange');
    if (!action.order && exchanged?.original.place.kind === 'hand' && exchanged.original.all)
      return { ...action, order: shuffledIds(table.hand) };
    if (!action.order && steps.some((s) => s.kind === 'shuffle')) {
      // The cards a take into the draw deck takes (Elder T'Pol, #2282, #2360), a place of the discard pile's cards (#2015,
      // #2359, Three of Nine Tactician Drone), or an exchange of the discard pile (#2303, Observation Drone), join the draw
      // deck before its shuffle.
      const exchange = instructionOf(steps, 'exchange');
      const place = instructionOf(steps, 'place');
      const fromDiscard =
        instructionOf(steps, 'take')?.to.kind === 'drawDeck' ||
        (place?.of.kind === 'pickedFromSource' && place.of.source.kind === 'discardPile') ||
        exchange?.original.place.kind === 'discardPile';
      const joining = fromDiscard && Array.isArray(action.ids) ? table.discard.filter((c) => action.ids!.includes(c.id)) : [];
      // The ability's own card, placed in the draw deck (#3072, Waken Superior Sleeper; #2697, Historical Monitor), from the
      // resolving zone or the discard pile. With no place of its own in the order it would be the last card of the deck.
      if (place?.of.kind === 'thisCard' && place.to.kind === 'drawDeck') {
        const own =
          subject.kind === 'resolving' ? subject.event.id : subject.kind === 'trigger' ? subject.pending.target.source : subject.pending.id;
        joining.push(...[...table.resolving, ...table.discard].filter((c) => c.id === own && !c.removedFromGame));
      }
      // A shuffle of the hand into the draw deck (#2175, Briori Sector) takes the hand in too.
      if (steps.some((s) => s.kind === 'shuffle' && s.withHand)) joining.push(...table.hand);
      // A card of the hand placed on the deck for its shuffle (#3089, Spock Flirting with Danger).
      if (place?.of.kind === 'fromHand' && place.to.kind === 'drawDeckTop' && Array.isArray(action.ids))
        joining.push(...table.hand.filter((c) => action.ids!.includes(c.id)));
      // The cards an examine takes into hand before the shuffle of the rest (#3089, Areel Shaw).
      const taken = instructionOf(steps, 'examine') && Array.isArray(action.take) ? action.take : [];
      const leaving =
        download?.of.kind === 'copyOfCommanded'
          ? [downloadCopyOf(table, action.personnelId ?? '')?.id]
          : [
              ...(Array.isArray(action.ids) && !joining.length ? action.ids : []),
              ...(Array.isArray(action.deckIds) ? action.deckIds : []),
              ...taken,
            ];
      out = { ...out, order: shuffledIds([...table.drawDeck.filter((c) => !leaving.includes(c.id)), ...joining]) };
    }
    // A random discard from the hand (#2531, Disruptive Presence) carries the roll, so undo, redo and a reload discard
    // the same card.
    // A removal of a random card of a source (#2689, Warrior's Resolve), and a return of a random personnel present
    // (#2784, Rachel Garrett), carry their roll the same way.
    if (
      out.roll === undefined &&
      steps.some(
        (s) =>
          (s.kind === 'return' && s.of.kind === 'randomPresent') ||
          (s.kind === 'discard' && s.of.kind === 'randomFromHand') ||
          (s.kind === 'removeFromGame' && s.of.kind === 'randomFromSource'),
      )
    )
      out = { ...out, roll: Math.random() };
    // A download played aboard a ship (#1811) is a play, so it checks uniqueness (#1821).
    const card = download && action.shipId && action.ids?.length === 1 ? table.drawDeck.find((c) => c.id === action.ids![0]) : undefined;
    const warnings =
      checkRules && card && action.shipId && !action.ruleWarnings
        ? ruleWarningsOf(table, card, { zone: 'crew', shipId: action.shipId }, true)
        : [];
    return warnings.length ? { ...out, ruleWarnings: warnings } : out;
  }
  if (action.type === 'downloadForCharge') {
    if (action.order) return action;
    return { ...action, order: shuffledIds(table.drawDeck.filter((c) => !action.ids.includes(c.id))) };
  }
  if (action.type === 'missionSpend') {
    // A spend whose instructions shuffle the draw deck gets the order of the cards that stay in it.
    const offer = missionSpendOffersOf(table, log).find((o) => o.slot === action.slot);
    if (action.order || !offer?.spend.steps.some((s) => s.kind === 'shuffle')) return action;
    const leaving = action.ids ?? [];
    return { ...action, order: shuffledIds(table.drawDeck.filter((c) => !leaving.includes(c.id))) };
  }
  if (action.type === 'batch') {
    if (!action.actions.some((a) => a.type === 'shuffle' || a.type === 'drawCard' || a.type === 'flip' || a.type === 'move')) {
      return action;
    }
    const turnFacts = turnFactsOf(log, table.turn);
    // The moves of a completion's effect (#1757) are no plays: they take no charge.
    const effect = !!completionOf(action.actions);
    let state = table;
    const actions = action.actions.flatMap((a) => {
      const chosen = effect && a.type === 'move' ? [a] : withOrderAndCharge(state, a, turnFacts, checkRules);
      state = chosen.reduce(tableReducer, state);
      return chosen;
    });
    return { ...action, actions };
  }
  if ((action.type === 'startAttempt' || action.type === 'botAttempt') && action.downloadId && !action.downloadOrder) {
    // A download as the attempt begins (#1828) shuffles the draw deck in an order the page chooses.
    const { downloadId } = action;
    const ordered = { ...action, downloadOrder: shuffledIds(table.drawDeck.filter((c) => c.id !== downloadId)) };
    return checkRules ? withRuleWarnings(table, [ordered])[0] : ordered;
  }
  const chosen = withOrderAndCharge(table, action, action.type === 'move' ? turnFactsOf(log, table.turn) : noTurnFacts(), checkRules);
  return chosen.length === 1 ? chosen[0] : { type: 'batch', actions: chosen };
}

// The rolls of the random steps of an attempt ability's cost (#2641, The Rite of Emergence's "discard two random cards
// from hand"): each step rolls one card on the hand the steps before it leave, so the second never takes the first's,
// and the action carries the picks of every step in order, the player's and the rolled, so an undo, a redo and a reload
// discard the same. An action that holds them already, or whose cost rolls nothing, is unchanged.
function attemptCostRolled(table: TableState, action: Extract<GameAction, { type: 'useAttemptAbility' }>): GameAction {
  const source = findInstanceAnywhere(table, action.id)?.instance;
  const ability = source?.card ? attemptAbilitiesOfTitle(cardDisplayName(source.card)).find((a) => a.index === action.index) : undefined;
  const cost = ability?.cost ?? [];
  if (!cost.some(stepIsRandom)) return action;
  const given = Array.isArray(action.picks) ? action.picks : action.ids !== undefined ? [action.ids] : [];
  if (given.length !== cost.filter(stepNeedsPick).length) return action;
  const taken = new Set(given.flat());
  const picks: string[][] = [];
  let next = 0;
  for (const step of cost) {
    if (stepNeedsPick(step)) picks.push(given[next++]);
    else if (stepIsRandom(step)) {
      const candidates = attemptRandomCandidatesOf(table, step, action.id).filter((id) => !taken.has(id));
      if (!candidates.length) return action;
      const id = candidates[Math.floor(Math.random() * candidates.length)];
      taken.add(id);
      picks.push([id]);
    }
  }
  const { ids: _ids, ...rest } = action;
  return { ...rest, picks };
}

// The roll of a `killRandomPresent` prevent (#2617): one of the personnel present with its subject, at random.
function withInsteadKill(
  table: TableState,
  action: Extract<GameAction, { type: 'useTrigger' }>,
  offer: TriggerOffer,
): Extract<GameAction, { type: 'useTrigger' }> {
  const subjects = preventableSubjectsOf(offer, table);
  const subject = action.subject ?? action.subjects?.[0] ?? (subjects.length === 1 ? subjects[0] : undefined);
  const candidates = insteadKillCandidatesOf(table, subject);
  return candidates.length ? { ...action, insteadId: candidates[Math.floor(Math.random() * candidates.length)] } : action;
}

// The rolls of a 3.g response (#2185), made here so the reducer rolls nothing: the personnel a random kill takes
// (`faceKillCandidatesOf`), and the kept roll of the dilemma again over the group the response leaves.
function withFaceRolls(
  table: TableState,
  log: RecordEntry[],
  action: Extract<GameAction, { type: 'useTrigger' }>,
  offer: TriggerOffer,
): GameAction {
  let out = action;
  if (!out.ids && offer.row.steps.some((s) => s.kind === 'kill' && s.of.kind === 'randomAboutToFace')) {
    const candidates = faceKillCandidatesOf(table);
    if (candidates.length) out = { ...out, ids: [candidates[Math.floor(Math.random() * candidates.length)]] };
  }
  const next = gameReducer({ table, log, undo: [], redo: [] }, out).table;
  const snapshot = next.attempt?.revealSnapshot;
  if (!snapshot || snapshot.personnel === table.attempt?.revealSnapshot?.personnel) return out;
  const picks = revealPicksOf(next, Math.random);
  return picks ? { ...out, picks } : out;
}
