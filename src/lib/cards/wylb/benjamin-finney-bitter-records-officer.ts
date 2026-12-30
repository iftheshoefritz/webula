import { defineCard } from '../model';
import { boughtByCost } from '../effectAbilities';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Benjamin Finney Bitter Records Officer', [
  costAction('You may play this personnel at cost +2 to name a skill.', mayCostModel(2, 'Name a skill')),
  // (#3090) "Each player" is the player alone on the solo table (#2242): the bot has no hand. The named skill is kept on
  // his card for the place after the reveal, and each revealed personnel with it goes on top of the player's own deck.
  boughtByCost(
    "Each player reveals his or her hand and places each revealed personnel with that skill on top of his or her owner's deck.",
    {
      steps: [
        { kind: 'chooseValue', of: { kind: 'skill', exclude: [], anySkill: true } },
        { kind: 'reveal', of: { kind: 'hand' } },
        {
          kind: 'place',
          of: { kind: 'revealedThisWay', test: [{ types: ['personnel'] }], namedSkill: true },
          to: { kind: 'drawDeckTop' },
        },
      ],
      text: "Name a skill. Each player reveals his or her hand and places each revealed personnel with that skill on top of his or her owner's deck.",
    },
  ),
]);
