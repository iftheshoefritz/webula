import { exchangePersonnelFromHand } from '../../effectSteps';
import { WHILE_COST } from '../missionAbilities';
import { defineCard } from '../model';
import { resolvedAs } from '../effectAbilities';
import { costRule } from '../costAbilities';

export default defineCard('Vidiian Organ Bank', [
  resolvedAs(
    'To play this event, you must command three [Vid] personnel. Exchange a [Vid] personnel in hand with a [Vid] personnel you command and own. Destroy this event. While you command two completed missions, this card gains Recall: 1. <i>(While this event is in your discard pile, you may play it from your discard pile at cost +1, then remove it from the game.)</i>',
    [exchangePersonnelFromHand({ affiliation: 'vidiian' })],
    // The hand side on the prompt (#2463); the table side then in the carousel, or the panel with the carousel off (#2464).
    { prompt: 'inPlace' },
  ),
  costRule(
    'While you command two completed missions, this card gains Recall: 1. <i>(While this event is in your discard pile, you may play it from your discard pile at cost +1, then remove it from the game.)</i>',
    {
      // "While you command two completed missions, this event gains Recall: 1."
      family: 'ownCost',
      recall: (facts) => ((facts.missions ?? []).filter((m) => m.completed).length >= 2 ? 1 : null),
    },
    WHILE_COST,
  ),
]);
