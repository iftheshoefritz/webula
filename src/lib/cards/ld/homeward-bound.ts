import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import type { PlayRow } from '../../playModels/rows';
import { whenPlayed, ordered } from '../effectAbilities';
import { unstop } from '../../effectSteps';
import { allConditions, completedMissions, commands, type Condition } from '../../tableView';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { ONE_COPY_EACH_TURN } from '../../useLimit';

// Homeward Bound's play requirement (#2402); a stopped personnel's icons cannot be used (Glossary › stopped, p. 20).
const HOMEWARD_BOUND_HOLDS = allConditions(
  completedMissions({ query: { quadrant: 'd', type: 's' } }),
  commands(commandedPersonnel({ icon: '[voy]' }), '[Voy] personnel', { min: 3 }),
).holds;

const HOMEWARD_BOUND_REQUIREMENT: Condition = {
  holds: HOMEWARD_BOUND_HOLDS,
  text: () => 'you must command a completed [DQ] space mission and three [Voy] personnel',
};

// Homeward Bound's "when you play" loss (#2507), which its order's use runs first.
const HOMEWARD_BOUND_PLAYED: PlayRow = {
  text: 'If you command a planet mission, lose 5 points.',
  steps: [{ kind: 'score', points: -5, ifCommandsMission: 'planet' }],
};

export default defineCard('Homeward Bound', [
  // The play requirement (#2402): the rule check warns on a play without it, and the order shows it as its
  // condition. "Only one copy … each turn" is a limit of every copy, on the order.
  {
    ...modifier(
      'To play this interrupt, you must command a completed [DQ] space mission and three [Voy] personnel. You may only play one copy of this interrupt each turn.',
      PLAYED,
      toPlay(HOMEWARD_BOUND_REQUIREMENT),
    ),
    limit: ONE_COPY_EACH_TURN,
  },
  // "When you play this interrupt, if you command a planet mission, lose 5 points." (#2507): a response to the card's own
  // play (Glossary › playing a card, steps 8–9, p. 18), mandatory, a loss of points only with a planet mission. The
  // order's use is the play of the interrupt, so the order runs these steps first, the one copy of them: each play
  // loses 5 once.
  whenPlayed('When you play this interrupt, if you command a planet mission, lose 5 points.', HOMEWARD_BOUND_PLAYED),
  // An interrupt's order (#2402), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
  // includes playing interrupts") and removes it from the game. Its steps are the "when you play" loss above, then the
  // unstop of each stopped personnel at a [DQ] space mission.
  {
    ...ordered({
      text: 'Unstop each of your stopped personnel at a [DQ] space mission. Remove this interrupt from the game.',
      cost: [],
      condition: { kind: 'table', ...HOMEWARD_BOUND_REQUIREMENT },
      limit: ONE_COPY_EACH_TURN,
      removeFromGame: true,
      steps: [
        ...HOMEWARD_BOUND_PLAYED.steps,
        unstop(0, 'stopped personnel at a [DQ] space mission', [{ types: ['personnel'] }], {
          each: true,
          atMissions: { quadrant: 'd', missionType: 'space' },
        }),
      ],
    }),
    // The clause of the order states no limit: the play requirement's does.
    limit: undefined,
  },
]);
