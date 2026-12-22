import { useState, useEffect } from 'react';
import { CHARGE_CHIP_MS, type UseHandlers, type DeckDiscardHandlers } from './TurnCounters';
import { cardDisplayName } from '../../../lib/cardCount';
import { tableLimits, turnCounters, entryCharges } from './game/record/facts';
import { entryRuleWarnings, ChargeTarget } from './game/record/entries';
import { costUseAvailable } from './game/costs';
import { TableState, resolvingTop } from './tableReducer';
import { GameAction } from './game/state';
import type { GameState } from './game/state';
import type { PendingOrder, PendingPlayEffect, PendingTrigger } from './game/pending';
import type { TriggerOffer } from './triggers';

// The turn, the score and the charges of the practice table (#2225): the next-turn button and what holds it, the
// score buttons, the counters of the turn, and the chip of the last charge with its corrections. It holds page
// state and dispatches to the game model; the gate of the turn stays in `gameReducer`.
export interface TurnControlsArgs {
  table: TableState;
  game: GameState;
  dispatch: (action: GameAction) => void;
  turnCountersOn: boolean;
  pendingPlay: PendingPlayEffect | null;
  pendingOrder: PendingOrder | null;
  pendingTrigger: PendingTrigger | null;
  endOfTurnOffer: TriggerOffer | undefined;
}

export function useTurnControls({
  table,
  game,
  dispatch,
  turnCountersOn,
  pendingPlay,
  pendingOrder,
  pendingTrigger,
  endOfTurnOffer,
}: TurnControlsArgs) {
  const { turn } = table;
  // The brief chip of the last charge: the index of its entry in the log. It is page state, so a
  // reload does not bring it back. A newer charge replaces it, undo and redo remove it, and it shows
  // only while its entry is of the current turn, so the next turn removes it too.
  const [chargeChip, setChargeChip] = useState<{ entry: number } | null>(null);
  useEffect(() => {
    if (!chargeChip) return;
    const timer = setTimeout(() => setChargeChip(null), CHARGE_CHIP_MS);
    return () => clearTimeout(timer);
  }, [chargeChip]);
  // Moves the turn to its next segment, or at the end of the turn raises the turn counter by one and
  // unstops every stopped personnel card on the table (#718, #1605).
  // The turn waits while an event resolves (#1728): the reducer ignores the action then too.
  // A pending "when you play" effect holds it too (#1800).
  const resolving = resolvingTop(table);
  const turnBlockedBy = resolving
    ? `Resolve ${cardDisplayName(resolving.card)} first`
    : pendingPlay
      ? `Resolve ${pendingPlay.name} first`
      : pendingOrder
        ? `Resolve ${pendingOrder.name} first`
        : pendingTrigger
          ? `Resolve ${pendingTrigger.name} first`
          : null;
  const turnWarning = endOfTurnOffer ? `Resolve ${endOfTurnOffer.name} first` : null;
  const nextTurn = () => {
    if (turnBlockedBy) return;
    dispatch({ type: 'advanceSegment' });
  };

  // Changes the score counter by SCORE_STEP points (#719), clamped by the reducer to the
  // 0-140 range.
  const adjustScore = (delta: number) => {
    dispatch({ type: 'adjustScore', delta });
  };

  // The counters of the turn (#1607), derived from the log, and the corrections of its charges.
  const currentLimits = turnCountersOn ? tableLimits(table) : null;
  const currentCounters = currentLimits
    ? turnCounters(game.log, turn, currentLimits.grants, currentLimits.caps, currentLimits.choices)
    : null;
  const chipCharges = chargeChip && game.log[chargeChip.entry]?.turn === turn ? entryCharges(game.log, chargeChip.entry) : [];
  // The warnings of the play rules the chip's entry broke (#1821): they show with Counters on or off.
  const chipWarnings = chargeChip && game.log[chargeChip.entry]?.turn === turn ? entryRuleWarnings(game.log[chargeChip.entry]) : [];
  const chargeChipShown = (turnCountersOn && chipCharges.length > 0) || chipWarnings.length > 0;
  // `source` names the model whose choice the player took (#1654), and `count` the count of a counted
  // choice (#1695).
  const correctCharge = (target: ChargeTarget, cost: number, source?: string, count?: number) =>
    dispatch({ type: 'correctCharge', target, cost, ...(source ? { source } : {}), ...(count !== undefined ? { count } : {}) });
  // A model's choice that raises the turn's limit (#1655), "Tricia Jenkins".
  const raiseLimit = (target: ChargeTarget, delta: number, source: string) =>
    dispatch({ type: 'adjustCounterLimit', delta, source, target });
  // A use of a card on the table for a play (#1713), Delivery Boy's, from the chip, the list or the card.
  const cardUseHandlers: UseHandlers = {
    onUse: (target, id) => dispatch({ type: 'useCard', target, id }),
    available: (use) => costUseAvailable(table, use, game.log),
  };
  // A choice that discards the top of the draw deck (#1744), Type III Galor's, from the chip or the list.
  const deckDiscardHandlers: DeckDiscardHandlers = {
    onDiscard: (target, source) => dispatch({ type: 'discardForCharge', target, source }),
    deckCount: table.drawDeck.length,
  };
  // The cards that offer a use for a charge of this turn's play and draw (#1713), each for the latest
  // charge it can still serve, so its badge takes that one.
  // Issue #1789: the play of a card placed on a mission card whose "when you play" effect names a card asks for the
  // name through its `nameCard` step. Each such card on a mission card shows its name, or "Name a card", in the

  return {
    chargeChip,
    setChargeChip,
    turnBlockedBy,
    turnWarning,
    nextTurn,
    adjustScore,
    currentCounters,
    chipCharges,
    chipWarnings,
    chargeChipShown,
    correctCharge,
    raiseLimit,
    cardUseHandlers,
    deckDiscardHandlers,
  };
}
