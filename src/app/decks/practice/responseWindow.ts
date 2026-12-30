// The response window of the practice table (#2006, part 2 of #2004): the order in which the "When" responses to an
// event are offered. Rulebook v4, Glossary › actions › Response actions, p. 15, and, for a play, Glossary › playing a
// card, steps 3–9, p. 18:
//
// 1. cost modifiers "occur before a card's cost is paid, and before any other response action" (play step 3). The cost
//    models are the charge chip's, so a trigger row of that kind is rare; when one stands it goes first;
// 2. prevent responses "are taken after costs are paid, but before any other response action can be taken" (steps
//    5–6), mandatory first. "If a card, action, or effect is prevented, no further response actions to that card,
//    action, or effect may be taken": a used prevent ends the other offers of its event (`pendingTriggersOf`), and
//    "any costs of the prevented action remain paid", since the window changes no charge;
// 3. the mandatory responses, in any order the player picks: "each player chooses any one of his or her mandatory
//    response actions" (step 8). A copy is a source, so each copy offers its own: "he or she must perform that action
//    once for each copy";
// 4. the optional ones (step 9). "The opportunity to take response actions ends when all players pass
//    consecutively": Pass skips every optional offer that stands, in one `triggersPassed` entry. The player's next step
//    does too (#3138, `declinedStepState`): the bot's Resolve, its draw, Attempt done or a draw declines them, in its own
//    entry, so an optional offer never holds the game; a mandatory one does (`stepHeldBy`).
//
// "All interrupt response actions are optional. For non-interrupt response actions, optional response actions use the
// word 'may'. Mandatory response actions do not": `responseOfRow` reads that from the card definitions. A `botDeck`
// response of the same stage goes after the player's, in turn order. The table still forces nothing: a mandatory
// response has Skip, as every offer had before (#1904), but no optional one is offered until the mandatory ones are
// taken or skipped.
//
// The window is derived from the offers, never stored. It imports no React.

import { responseOfRow, type ResponseStage, type RowResponse } from '../../../lib/triggers';
import type { TriggerOffer } from './triggers';

// The order of the stages is `RESPONSE_STAGES` (`src/lib/triggers`), which the trigger registry sorts its rows by too.
export type { ResponseStage };

export interface ResponseWindow {
  stage: ResponseStage;
  /** The offers of the stage, the player's first. */
  offers: TriggerOffer[];
  /** The offers Pass skips: the optional offers of the stage, once no mandatory one is left. Empty: no Pass. */
  pass: TriggerOffer[];
}

const responseOfOffer = (o: TriggerOffer): RowResponse => responseOfRow(o.row);

// The player's offers, then the bot's.
const inTurnOrder = (offers: TriggerOffer[]): TriggerOffer[] => [
  ...offers.filter((o) => o.row.source !== 'botDeck'),
  ...offers.filter((o) => o.row.source === 'botDeck'),
];

// A stage of `offers`: its mandatory offers while one stands, then its optional ones, which Pass skips.
function stageOf(stage: ResponseStage, offers: TriggerOffer[], responseOf: (o: TriggerOffer) => RowResponse): ResponseWindow {
  const mandatory = offers.filter((o) => responseOf(o).mandatory);
  if (mandatory.length) return { stage, offers: inTurnOrder(mandatory), pass: [] };
  const optional = inTurnOrder(offers);
  return { stage, offers: optional, pass: optional };
}

/**
 * The window of the standing offers (#2006): the first stage with an offer, cost modifiers, prevents, then the other
 * responses, mandatory before optional; null with no offer.
 */
export function responseWindowOf(
  offers: TriggerOffer[],
  responseOf: (o: TriggerOffer) => RowResponse = responseOfOffer,
): ResponseWindow | null {
  if (!offers.length) return null;
  const of = (kind: RowResponse['kind']) => offers.filter((o) => responseOf(o).kind === kind);
  const costModifiers = of('costModifier');
  if (costModifiers.length) return stageOf('costModifier', costModifiers, responseOf);
  const prevents = of('prevent');
  if (prevents.length) return stageOf('prevent', prevents, responseOf);
  const rest = stageOf('optional', of('other'), responseOf);
  return rest.pass.length ? rest : { ...rest, stage: 'mandatory' };
}
