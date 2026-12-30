import { examineCards } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Improved Scenery', [
  // An interrupt's order (#2604), in a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is
  // the bot's, "an opponent's dilemma pile" (#2242). Its use plays it (Rulebook v4, 2. Execute Orders, p. 10) and
  // removes it from the game (Glossary › remove from the game, p. 19). The cost is what comes before "to" (Glossary ›
  // actions, p. 15): one card of the hand at random, never this one, rolled on the page. The examine shows the player as
  // many of the top dilemmas as the printed cost of that card (`discardedCost`), and returns them where they came from
  // (Glossary › examine, p. 17); with fewer there, those there are (Glossary › actions › Effects, p. 15).
  ordered({
    text: "Discard a random card from hand to examine a number of dilemmas on the top of an opponent's dilemma pile equal to the cost of the discarded card. Remove this interrupt from the game.",
    cost: [{ kind: 'discard', of: { kind: 'randomFromHand' } }],
    steps: [examineCards({ kind: 'dilemmaPileTop', count: { kind: 'discardedCost' } })],
    needsOpponentDilemmaPile: true,
    removeFromGame: true,
  }),
]);
