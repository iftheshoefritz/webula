import { examineCards } from '../../effectSteps';
import { defineCard } from '../model';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Worf Principled Warrior', [
  // (#2841) In a bot game only (`needsOpponentDilemmaPile`), where the table's dilemma pile is the bot's, "an
  // opponent's dilemma pile" (#2242). The examine shows the player as many of the top dilemmas as the unstopped [NA]
  // Honor personnel the player commands, three at most; Worf himself is not [NA]. "Then replace them in the same order"
  // needs no step: "If you are not told where to place the card afterward, return it to where it came from"
  // (Glossary › examine, p. 17). With fewer there, those there are (Glossary › actions › Effects, p. 15).
  whenPlayed(
    "When you play this personnel, examine a number of cards from the top of an opponent's dilemma pile equal to the number of [NA] Honor personnel you command (limit three). Then replace them in the same order.",
    {
      steps: [
        examineCards({
          kind: 'dilemmaPileTop',
          count: {
            kind: 'personnelYouCommand',
            test: [{ types: ['personnel'], affiliations: ['non-aligned'], skills: ['honor'] }],
            max: 3,
          },
        }),
      ],
      text: "Examine a number of cards from the top of an opponent's dilemma pile equal to the number of [NA] Honor personnel you command (limit three). Then replace them in the same order.",
      needsOpponentDilemmaPile: true,
    },
  ),
]);
