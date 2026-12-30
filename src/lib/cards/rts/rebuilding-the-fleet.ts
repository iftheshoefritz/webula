import { shuffle, drawPerDiscardCard } from '../../effectSteps';
import { toPlay } from '../../modifiers/builders';
import { type Condition, commands } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';
import { SKILL_INDEX } from '../../dilemmaBot/requirements';
import { commandedPersonnel } from '../../costModels/titles/commanded';

// Rebuilding the Fleet's play requirement (#2639): an unstopped personnel with 2 Engineer, or one with 2 Medical. Two
// personnel with one each, or one personnel with one of each, do not meet it. `commands` counts the two selections
// together, so one of either meets it.
const REBUILDING_THE_FLEET_REQUIREMENT: Condition = commands(
  [
    commandedPersonnel({ where: (p) => (p.skills[SKILL_INDEX.engineer] ?? 0) >= 2 }),
    commandedPersonnel({ where: (p) => (p.skills[SKILL_INDEX.medical] ?? 0) >= 2 }),
  ],
  'a personnel with 2 Engineer or 2 Medical',
  { text: 'you must command a personnel with 2 Engineer or a personnel with 2 Medical' },
);

export default defineCard('Rebuilding the Fleet', [
  // The play requirement (#2639), as Coordinated Attack's (#2403).
  modifier(
    'To play this interrupt, you must command a personnel with 2 Engineer or a personnel with 2 Medical.',
    PLAYED,
    toPlay(REBUILDING_THE_FLEET_REQUIREMENT),
  ),
  // The order (#2639), used from the hand (Rulebook v4, 2. Execute Orders, p. 10: "This includes playing interrupts").
  // One stage: each personnel and ship of the discard pile into the deck, with no pick, the shuffle, then the draw of
  // the ships of cost 6 or more the discard pile held as the stage started, the count made before the shuffle (limit
  // 6). Rebuilding the Fleet stays in the resolving zone while its steps run (#2595) and is no personnel or ship, so it
  // is not shuffled in. "Each player": only the player's own half, since the bot has no discard pile, deck or hand
  // (#2242, #2443).
  ordered({
    text: 'Each player counts the number of ships costs 6 or more in his or her discard pile. Then each player shuffles each personnel and ship from his or her discard pile into his or her deck and draws cards equal to the number of ships counted (limit 6).',
    cost: [],
    condition: { kind: 'table', ...REBUILDING_THE_FLEET_REQUIREMENT },
    steps: [
      {
        kind: 'take',
        of: {
          kind: 'eachFromSource',
          source: { kind: 'discardPile' },
          test: [{ types: ['personnel'] }, { types: ['ship'] }],
          testText: 'personnel and ship',
        },
        to: { kind: 'drawDeck' },
      },
      shuffle(),
      drawPerDiscardCard([{ types: ['ship'], costAtLeast: 6 }], 6),
    ],
  }),
]);
