import { toPlay } from '../../modifiers/builders';
import { holdsInHand, hasCaptive } from '../../tableView';
import { downloadTakes } from '../../effectSteps';
import type { Cost } from '../../costSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Ambitious Intellect (#2637): "discard a Genetically Enhanced personnel from hand", the cost of each of its abilities.
const GENETICALLY_ENHANCED_PERSONNEL = [{ types: ['personnel'], keywords: ['genetically enhanced'] }];

const AMBITIOUS_INTELLECT_COST: Cost = [
  {
    kind: 'discard',
    of: { kind: 'fromHand', count: 1, test: GENETICALLY_ENHANCED_PERSONNEL, text: 'a Genetically Enhanced personnel' },
  },
];

export default defineCard('Ambitious Intellect', [
  // "To play this interrupt, discard a Genetically Enhanced personnel from hand." (#2637, batch 13b-2 of #2361) is the
  // cost of each of its two abilities, which each pays. As a play requirement the rule check warns while the hand
  // holds no Genetically Enhanced personnel.
  modifier(
    'To play this interrupt, discard a Genetically Enhanced personnel from hand.',
    PLAYED,
    toPlay(
      holdsInHand((c) => downloadTakes({ test: GENETICALLY_ENHANCED_PERSONNEL }, c.row), {
        text: 'you have a Genetically Enhanced personnel in hand',
      }),
    ),
  ),
  // A response from the hand while the faced dilemma's Resolve is about to return it to the dilemma pile
  // (`aboutToReturn`). The event holds only in a bot game, during the player's attempt, where the dilemma is the bot's,
  // so it is "an opponent's dilemma" (#2242). The removal replaces the return, so the dilemma's Resolve ends there.
  // Glossary › remove from the game (p. 19): "do not place it in any discard pile. Instead, separate it from all other
  // cards in the game." The table keeps it in the discard pile, flagged. "All interrupt response actions are
  // optional." (Glossary › actions › Response actions, p. 15)
  triggered(
    { when: 'dilemma.aboutToReturn' },
    triggerRow(
      "When an opponent's dilemma is about to be returned to its owner's dilemma pile during your mission attempt, remove that dilemma from the game.",
      'hand',
      { kind: 'aboutToReturn' },
      [{ kind: 'removeFromGame', of: { kind: 'eventDilemma' } }],
      { may: true, useCost: AMBITIOUS_INTELLECT_COST },
    ),
  ),
  // An interrupt's order, used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This includes
  // playing interrupts"). "A captive you command" is a personnel in the player's brig: the table reads every card there
  // as the player's captive, as Face Off and Torture do, though "You do not command a personnel in your brig" (Other
  // Important Rules › Brig and Captives, p. 14). The player picks the captive; it joins the away team of a headquarters
  // mission the player commands. The order shows "you have a captive" as its condition; with none, the place has no
  // effect (Glossary › actions › Effects, p. 15).
  ordered({
    text: 'Place a captive you command on your headquarters mission.',
    cost: AMBITIOUS_INTELLECT_COST,
    condition: { kind: 'table', ...hasCaptive() },
    steps: [
      {
        kind: 'place',
        of: { kind: 'pickedFromSource', source: { kind: 'brig' }, upTo: 1, test: [{ types: ['personnel'] }], testText: 'a captive' },
        to: { kind: 'headquarters' },
      },
    ],
  }),
]);
