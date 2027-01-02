// The game model of the practice table (#2214, #2219): `gameReducer`, the page's reducer. It wraps
// `tableReducer`, writes one entry of the record (`record/`) for each player action, keeps undo
// (#1194) and redo (#1403), and handles the actions that read the record or run an effect itself.
// The text of the log (`gameLogText.ts`) only reports what this model and the record hold.
//
// The state and the actions are in `state.ts`. The rules the reducer applies are beside it, each a
// module of its own: `pending.ts` (the effect in progress, which gates the turn), `effectInProgress.ts`
// (its field on the table, #2220), `runStage.ts` and
// `effectSteps.ts` (the stages of an effect, the mission spends), `uses.ts` (the uses of triggers,
// orders and attempt abilities), `costs.ts` (the costs, the charges and the downloads), `resolve.ts`
// (the resolve of a dilemma and the Cancel of a resolving event), and `withShuffleOrders.ts` (what
// the page fills in before a dispatch: the random orders, the charges and the rule warnings).
//
// Beside each entry the state keeps the table from just before its action, for undo, and an undone
// entry keeps the table its action left, for redo. Those snapshots are the structured record of every
// random result: the order a shuffle replaced and the faces a shuffle of the dilemma pile turned down.
// The text never reads them, so the UI never shows them. In memory they are whole tables. The page
// saves them as the changes between neighbouring tables, under a key of their own (#1401,
// `gameHistory.ts`), so a reload keeps undo and redo.

import { TableAction, TableState, findInstanceAnywhere, resolvingTop, tableReducer } from '../tableReducer';
import { triggerRowsAtStep } from '../../../../lib/triggers';
import {
  aboutToDrawCardTriggersOf,
  aboutToFailTriggersOf,
  aboutToPlayTriggersOf,
  botDrawOffersOf,
  botResolveOffersOf,
  endOfTurnOffered,
  offerInWindow,
} from '../triggers';
import { recordEntryFor } from './record/entryFor';
import type { RecordEntry } from './record/entries';
import type { GameAction, GameState } from './state';
import { botRedrawUseOf, pendingOrderOf, pendingPlayEffectOf, pendingTriggerOf, playWindowOpen, withPlayConditionKept } from './pending';
import { withEffectEnds, withPlaysRecorded, withResolvingRecorded } from './effectInProgress';
import { cancelResolvingState, laterResolveState, withPreventUse, withResolvingSettled } from './resolve';
import {
  cardUseState,
  chargeCorrectionEntry,
  choosePersonnelState,
  counterLimitEntry,
  discardForChargeState,
  discountDismissedEntry,
  downloadForChargeState,
  setNamedState,
  withChargeNamed,
} from './costs';
import { effectSkipState, effectStepState, missionSpendState } from './effectSteps';
import { withStateEffects } from './stateEffects';
import { withPlacedBeneath } from './placedBeneath';
import {
  attemptAbilityUseState,
  declinedStepState,
  orderCancelState,
  orderUseState,
  triggerSkipState,
  triggerUseState,
  triggersPassState,
} from './uses';

// The page's reducer: the table, through `tableReducer`, and the log beside it. The log is built
// here, in the reducer, and not in an effect: StrictMode runs a reducer twice, and an append in an
// effect or a handler would log twice. An action that changes nothing returns the same state.
// Each entry keeps the table from before its action, and `undo` goes back to it and drops the
// entry (#1194). An action that makes no entry keeps no snapshot, so the undo of the next entry
// takes it back too. A deal and a reset empty both, so undo never goes past a deal. A restore
// takes the saved log (#1400) and the saved undo and redo histories (#1401), which are empty when the
// save has none.
// Undo keeps the undone entry and the table it leaves, and `redo` puts both back (#1403). Any other
// action that changes the table empties the redo history, logged or not, and so do a deal and a
// reset.
// The plays of the segment on the table follow the entries each action adds (#2220, `withPlaysRecorded`), and so do
// the records of the resolving cards (#2594, `withResolvingRecorded`). A play whose condition is read as it is played
// keeps the answer (#3111, `withPlayConditionKept`). An interrupt with nothing left to run leaves the
// zone once the responses to its play are done (#2596, `withResolvingSettled`), in the same action. A dilemma an effect
// placed beneath a mission outside an attempt meets the bot's dilemmas in the core (#3290, `withPlacedBeneath`), in the
// same entry. Last, a state effect
// whose condition the action made hold runs, in an entry of its own (#3099, `withStateEffects`).
export function gameReducer(state: GameState, action: GameAction): GameState {
  const recorded = withResolvingRecorded(
    state,
    action,
    withPlayConditionKept(withPlaysRecorded(state, action, heldPlayAnswered(state, action))),
  );
  return withStateEffects(state, action, withPlacedBeneath(state, action, withResolvingSettled(state, action, recorded)));
}

// The actions that leave a held counter draw held (#2439): the answers of its offers, a draw from the draw deck
// (`heldDrawState`), the history and a deal.
const KEEPS_HELD_DRAW: ReadonlySet<GameAction['type']> = new Set([
  'useTrigger',
  'skipTrigger',
  'passTriggers',
  'undo',
  'redo',
  'restore',
  'reset',
  'resetWithPiles',
]);

// Any other action that changes the game completes the held draw first (#2439), as a Skip would: the card moves at no
// charge in an entry of its own, then the action applies in its own, so one undo takes back the action and the next the
// draw, which leaves it held with its offers again. So a draw is never left held behind another action.
function heldDrawAnswered(state: GameState, action: GameAction): GameState {
  const next = reduce(state, action);
  if (!state.table.heldDraw || next === state || KEEPS_HELD_DRAW.has(action.type)) return next;
  if (action.type === 'drawCard' && action.from === 'drawDeck' && action.to === 'hand') return next;
  return reduce(heldDrawCompleted(state), action);
}

// The actions that leave a pending play pending (#2057): the answers of its offers and the steps of a response in
// progress, the history and a deal.
const KEEPS_HELD_PLAY: ReadonlySet<GameAction['type']> = new Set([
  'useTrigger',
  'skipTrigger',
  'passTriggers',
  'effectStep',
  'effectSkip',
  'undo',
  'redo',
  'restore',
  'reset',
  'resetWithPiles',
]);

// While a play is pending (#2057) and a response to it stands, the turn waits and a second play is refused: "Mandatory
// "prevent" response actions process …" (Glossary › playing a card, step 5, p. 18) before the card enters play. Any
// other action that changes the game lands the play first, as a Skip would, in an entry of its own, then applies in its
// own, so a play is never left pending behind another action.
function heldPlayAnswered(state: GameState, action: GameAction): GameState {
  const next = heldDrawAnswered(state, action);
  if (!state.table.heldPlay || KEEPS_HELD_PLAY.has(action.type)) return next;
  const waits = action.type === 'advanceSegment' || action.type === 'nextTurn' || playMovesOf(state.table, action).length > 0;
  if (waits && aboutToPlayTriggersOf(state).length) return state;
  if (next === state) return next;
  return heldDrawAnswered(heldPlayCompleted(state), action);
}

// The moves of an action that play a card that enters play (#2057): a charged move out of the hand or the discard pile,
// anywhere but the resolving zone, whose card a play that resolves (#2592) waits in instead.
function playMovesOf(table: TableState, action: GameAction): Extract<TableAction, { type: 'move' }>[] {
  const actions = action.type === 'batch' ? action.actions : action.type === 'move' ? [action] : [];
  return actions.filter((a): a is Extract<TableAction, { type: 'move' }> => {
    if (a.type !== 'move' || typeof a.cost !== 'number' || a.to === 'resolving') return false;
    const zone = findInstanceAnywhere(table, a.id)?.zone;
    return zone === 'hand' || zone === 'discard';
  });
}

// The pending play (#2057, Glossary › playing a card, p. 18), or null to apply the action at once, as before. A play of
// a card that enters play that an `aboutToPlay` row answers is held: "4. Active Player pays all costs of playing the
// card." Its `move` entry, with `held`, records the play and its charge, the action's other moves (the cards its cost
// reveals or discards) apply, and its cards stay where they are (`TableState.heldPlay`) while its offers stand.
function heldPlayState(state: GameState, action: GameAction): GameState | null {
  if (state.table.heldPlay || !triggerRowsAtStep('play.prevent', 'aboutToPlay').length) return null;
  const plays = playMovesOf(state.table, action);
  if (!plays.length || (action.type !== 'move' && action.type !== 'batch')) return null;
  const actions = action.type === 'batch' ? action.actions : [action];
  const entry = recordEntryFor(state.table, action, actions.reduce(tableReducer, state.table));
  if (entry?.kind !== 'move') return null;
  const paid = actions.filter((a) => !plays.includes(a as Extract<TableAction, { type: 'move' }>)).reduce(tableReducer, state.table);
  const held: GameState = {
    table: { ...paid, heldPlay: { moves: plays } },
    log: [...state.log, { ...entry, held: true }],
    undo: [...state.undo, state.table],
    redo: [],
  };
  return aboutToPlayTriggersOf(held).length ? held : null;
}

// The pending play lands (#2057): "7. If the playing of the card has not been prevented, that card enters play at the
// location specified by the Active Player" (Glossary › playing a card, p. 18). Its moves apply in an entry of their own,
// each play `paid`, so the charge is counted once, and its `played` event and "when you play" effect start there. Undo
// takes back the landing and leaves the play pending. A card no longer where it was played from stays where it is.
function heldPlayCompleted(state: GameState): GameState {
  const held = state.table.heldPlay;
  if (!held) return state;
  const { heldPlay: _landed, ...unheld } = state.table;
  const moves = held.moves
    .filter((m) => {
      const zone = findInstanceAnywhere(unheld, m.id)?.zone;
      return zone === 'hand' || zone === 'discard';
    })
    .map(({ costSource: _source, costUses: _uses, costReveal: _reveal, costDiscard: _discard, ruleWarnings: _warnings, ...m }) => m);
  const action: GameAction = moves.length === 1 ? moves[0] : { type: 'batch', actions: moves };
  const table = withEffectEnds(unheld, moves.reduce(tableReducer, unheld));
  const entry = recordEntryFor(unheld, action, table);
  if (!moves.length || entry?.kind !== 'move') return { ...state, table: unheld };
  const landed: RecordEntry = { ...entry, moves: entry.moves.map((m) => (m.costs ? { ...m, paid: true as const } : m)) };
  return { table, log: [...state.log, landed], undo: [...state.undo, state.table], redo: [] };
}

// A Skip, a Pass, a use or a response's last step that leaves no offer of the pending play and no response in progress
// lands it (#2057), in an entry of its own.
function withHeldPlayDone(state: GameState, next: GameState): GameState {
  if (next === state || !next.table.heldPlay || aboutToPlayTriggersOf(next).length || pendingTriggerOf(next)) return next;
  return heldPlayCompleted(next);
}

// The held draw completed while its offers still stand, past `heldDrawState`, which waits for them.
function heldDrawCompleted(state: GameState): GameState {
  const draw: TableAction = { type: 'drawCard', from: 'drawDeck', to: 'hand' };
  const table = tableReducer(state.table, draw);
  const entry = recordEntryFor(state.table, draw, table);
  if (table === state.table || !entry) return state;
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

function reduce(state: GameState, action: GameAction): GameState {
  if (action.type === 'undo') {
    if (!state.undo.length) return state;
    const entry = state.log[state.log.length - 1];
    return {
      table: state.undo[state.undo.length - 1],
      log: state.log.slice(0, -1),
      undo: state.undo.slice(0, -1),
      redo: [...state.redo, { entry, table: state.table }],
    };
  }
  if (action.type === 'redo') {
    if (!state.redo.length) return state;
    const step = state.redo[state.redo.length - 1];
    return {
      table: step.table,
      log: [...state.log, step.entry],
      undo: [...state.undo, state.table],
      redo: state.redo.slice(0, -1),
    };
  }
  // A correction changes no card, so its undo snapshot is the table as it is (#1607). A choice that names a dilemma
  // (#2141) also keeps the name and its turn on the played card, in the same transition, so one undo takes back both.
  if (action.type === 'correctCharge' || action.type === 'adjustCounterLimit' || action.type === 'dismissDiscount') {
    const entry =
      action.type === 'correctCharge'
        ? chargeCorrectionEntry(state, action)
        : action.type === 'adjustCounterLimit'
          ? counterLimitEntry(state, action)
          : discountDismissedEntry(state, action);
    if (!entry) return state;
    const table = entry.kind === 'chargeCorrected' && entry.named ? withChargeNamed(state, entry.target, entry.named) : state.table;
    return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
  }
  if (action.type === 'choosePersonnel') return choosePersonnelState(state, action);
  if (action.type === 'downloadForCharge') return downloadForChargeState(state, action);
  if (action.type === 'useCard') return cardUseState(state, action);
  if (action.type === 'discardForCharge') return discardForChargeState(state, action);
  if (action.type === 'cancelResolving') return cancelResolvingState(state);
  if (action.type === 'missionSpend') return missionSpendState(state, action);
  if (action.type === 'effectStep') return withHeldPlayDone(state, effectStepState(state, action));
  if (action.type === 'effectSkip') return withHeldPlayDone(state, effectSkipState(state));
  if (action.type === 'useOrder') return orderUseState(state, action);
  if (action.type === 'cancelOrder') return orderCancelState(state);
  if (action.type === 'useTrigger') return withHeldPlayDone(state, heldDrawReplaced(state, action, triggerUseState(state, action)));
  if (action.type === 'skipTrigger') return withHeldPlayDone(state, withHeldDrawDone(state, triggerSkipState(state, action)));
  if (action.type === 'passTriggers') return withHeldPlayDone(state, withHeldDrawDone(state, triggersPassState(state)));
  const heldPlay = heldPlayState(state, action);
  if (heldPlay) return heldPlay;
  if (action.type === 'drawCard' && action.from === 'drawDeck' && action.to === 'hand' && !action.held) {
    const held = heldDrawState(state, action);
    if (held) return held;
  }
  if (action.type === 'useAttemptAbility') return attemptAbilityUseState(state, action);
  // The bot's Resolve declines the optional offers of 3.g, or of an "about to" moment, and waits while a mandatory one
  // stands (#3138).
  if (action.type === 'resolveDilemma')
    return declinedStepState(state, botResolveOffersOf, (s) => laterResolveState(s, action) ?? tableActionState(s, action));
  // So does the bot's draw, for the offers of 1.b and 2.a (#3138).
  if (action.type === 'botDrawDilemmas')
    return declinedStepState(state, botDrawOffersOf, (s) => (action.redrawn ? botRedrawState(s, action) : tableActionState(s, action)));
  if (action.type === 'setNamed') return setNamedState(state, action);
  if (action.type === 'endAttempt') {
    const split = attemptDoneState(state);
    if (split) return split;
  }
  // The turn waits while a "when you play" effect is pending (#1800), as it does for a resolving event, and while
  // an order is (#1866).
  if (
    (action.type === 'advanceSegment' || action.type === 'nextTurn') &&
    (pendingPlayEffectOf(state) || pendingOrderOf(state) || pendingTriggerOf(state))
  )
    return state;
  // An end-of-turn offer (#1946, #2188) takes the turn through its discard segment, where it is offered; the page reads
  // the same `endOfTurnOffered` for the button's label.
  if (action.type === 'advanceSegment' && action.endOfTurn === undefined && state.table.segment === 'orders' && endOfTurnOffered(state))
    return gameReducer(state, { ...action, endOfTurn: true });
  if (action.type === 'restore') {
    return {
      table: tableReducer(state.table, action),
      log: 'log' in action ? (action.log ?? []) : [],
      undo: 'undo' in action ? (action.undo ?? []) : [],
      redo: 'redo' in action ? (action.redo ?? []) : [],
    };
  }
  if (action.type === 'reset' || action.type === 'resetWithPiles') {
    return { table: tableReducer(state.table, action), log: [], undo: [], redo: [] };
  }
  if (action.type === 'botAttempt' && action.redrawn) return botRedrawState(state, action);
  return tableActionState(state, action);
}

// A table action through `tableReducer`, in an entry of its own.
function tableActionState(state: GameState, action: TableAction | Extract<GameAction, { type: 'batch' }>): GameState {
  const actions = action.type === 'batch' ? action.actions : [action];
  // The ends of an effect in progress that a table action makes (#2220), such as the end of the orders segment.
  const table = withEffectEnds(state.table, actions.reduce(tableReducer, state.table));
  // An interrupt its order or trigger drives (#2595), or that a use played (#2596), leaves the resolving zone only when
  // that effect ends or its window closes, so a stray Resolved, drag or move of it does nothing: Undo takes back its use.
  const driven = state.table.effect?.resolving?.filter((r) => r.driver || r.use) ?? [];
  if (driven.some((r) => state.table.resolving.some((c) => c.id === r.id) && !table.resolving.some((c) => c.id === r.id))) return state;
  // Nor does the card leave while the responses to its play stand (#2596): its text has not resolved yet.
  const top = resolvingTop(state.table);
  if (top && !table.resolving.some((c) => c.id === top.id) && playWindowOpen(state)) return state;
  const entry = withPreventUse(state, action, recordEntryFor(state.table, action, table));
  if (table === state.table && !entry) return state;
  if (!entry) return { ...state, table, redo: [] };
  return { table, log: [...state.log, entry], undo: [...state.undo, state.table], redo: [] };
}

// Attempt done on a mission that is not completed (#2196), or null for the fail at once: "When you are about to fail a
// mission attempt …" responses come before the stop of 5.c. With one to offer, the attempt is failing (`failAttempt`)
// and its offers stand; the next Attempt done applies the fail, and declines the optional ones that stand (#3138). A
// mandatory one holds it.
function attemptDoneState(state: GameState): GameState | null {
  const attempt = state.table.attempt;
  if (!attempt || state.table.missions[attempt.missionIndex]?.completed) return null;
  if (attempt.failing)
    return aboutToFailTriggersOf(state).length
      ? declinedStepState(state, aboutToFailTriggersOf, (s) => reduce(s, { type: 'endAttempt' }))
      : null;
  const failing = gameReducer(state, { type: 'failAttempt' });
  return failing !== state && aboutToFailTriggersOf(failing).length ? failing : null;
}

// A bot attempt with a redraw (#2113): refused when no `botDeck` row is left to use, else applied as any table action,
// and its entry records the use.
function botRedrawState(state: GameState, action: Extract<TableAction, { type: 'botAttempt' | 'botDrawDilemmas' }>): GameState {
  const found = botRedrawUseOf(state);
  if (!found) return state;
  const table = tableReducer(state.table, action);
  const entry = recordEntryFor(state.table, action, table);
  if (table === state.table || !entry || (entry.kind !== 'botAttempt' && entry.kind !== 'botDrew')) return state;
  return { table, log: [...state.log, { ...entry, trigger: found.use }], undo: [...state.undo, state.table], redo: [] };
}

// The counter draw (#2439), "You may pay one counter to draw a card." (Play and Draw Cards, p. 8), or null for today's
// single draw. A charged draw that a "When you spend 1 counter to draw a card" row answers is held: the counter is spent
// in a `draw` entry with `held`, no card moves, and its offers stand (`aboutToDrawCardTriggersOf`), as Attempt done waits
// for "about to fail" (`attemptDoneState`). The next draw from the draw deck into the hand completes the held one at no
// charge, and declines the optional offers that stand (#3138); a mandatory one holds it.
function heldDrawState(state: GameState, action: Extract<TableAction, { type: 'drawCard' }>): GameState | null {
  if (state.table.heldDraw) {
    if (aboutToDrawCardTriggersOf(state).length) return declinedStepState(state, aboutToDrawCardTriggersOf, (s) => reduce(s, action));
    return action.cost === undefined && !action.ruleWarnings ? null : reduce(state, { type: 'drawCard', from: 'drawDeck', to: 'hand' });
  }
  if (typeof action.cost !== 'number' || !triggerRowsAtStep('cards.aboutToDraw', 'aboutToDrawCard').length) return null;
  const held = reduce(state, { ...action, held: true });
  return held !== state && aboutToDrawCardTriggersOf(held).length ? held : null;
}

// A use of an offer of the held draw replaces the draw (#2439), Cardassian Protectorate's "instead": the counter stays
// spent and no card is drawn, so the draw is no longer held. The undo of the use holds it again.
function heldDrawReplaced(state: GameState, action: Extract<GameAction, { type: 'useTrigger' }>, used: GameState): GameState {
  if (used === state || !used.table.heldDraw || offerInWindow(state, action.target)?.event.kind !== 'aboutToDrawCard') return used;
  const { heldDraw: _replaced, ...table } = used.table;
  return { ...used, table };
}

// A Skip or a Pass that leaves no offer of the held draw (#2439) completes it: the card moves, at no charge, in an entry
// of its own, so an undo of it leaves the draw held, and a draw from the draw deck completes it again.
function withHeldDrawDone(state: GameState, next: GameState): GameState {
  if (next === state || !next.table.heldDraw || aboutToDrawCardTriggersOf(next).length || pendingTriggerOf(next)) return next;
  return reduce(next, { type: 'drawCard', from: 'drawDeck', to: 'hand' });
}
