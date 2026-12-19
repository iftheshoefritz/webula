// The trigger rows of the rules of the table (#2188): an offer the rulebook makes, which no card text holds. A rule
// names no card, so it is no card definition (`src/lib/cards/`); its title is the rule's name, and a `triggerUsed`
// entry records that title as its card, so `triggerRowsOf` finds the row again. The offer's address marks it `rule`
// (`TriggerTarget.rule`), so it is never taken for a row of its source card.

import { REGISTRY } from '../dilemmaBot/pile/registry';
import { removeDamage } from '../effectSteps';
import type { TriggerRow } from './model';

/**
 * The removal of damage at a headquarters: "You may remove damage by taking a ship to a headquarters mission where you
 * would be allowed to play that ship. At the end of each of your turns, you may remove one damage card from each such
 * ship. … When you remove a damage card, place it in its owner's discard pile. Exception: Any dilemma is returned face
 * up to the bottom of its owner's dilemma pile." (Rulebook v4, Other Important Rules › Damage, p. 14). One offer per
 * such ship (`damagedShipAtHeadquarters`), at the end of the turn: "Each of these actions may be performed only once
 * per turn. You may perform them in any order." (Discard Excess Cards, p. 13).
 */
export const DAMAGE_RULE_ROW: TriggerRow = {
  title: 'Damage',
  text: 'Remove a damage card from this ship.',
  source: 'damagedShipAtHeadquarters',
  event: { kind: 'turnEnding' },
  may: true,
  steps: [removeDamage()],
};

/**
 * The bot's dilemmas placed on the player's table (#2191): one row per pile model with a `turn.end` hook, titled by the
 * dilemma, with the hook's text and its "may", offered at the end of each of the player's turns for each copy placed on
 * a mission card or a ship (`placedBotDilemma`). Its use runs the hook (`applyPlacedTurnEnd`); it has no steps. The
 * titles are the pile models', so no list here names a card.
 */
export const PLACED_DILEMMA_ROWS: readonly TriggerRow[] = [...REGISTRY.values()].flatMap((model) => {
  const hook = model.placed?.['turn.end'];
  return hook
    ? [
        {
          title: model.title,
          text: hook.text,
          source: 'placedBotDilemma' as const,
          event: { kind: 'turnEnding' as const },
          may: hook.may,
          steps: [],
        },
      ]
    : [];
});

/** Every row of a rule of the table. */
export const RULE_TRIGGER_ROWS: readonly TriggerRow[] = [DAMAGE_RULE_ROW, ...PLACED_DILEMMA_ROWS];
