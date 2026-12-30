import { ONE_COPY_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Torture', [
  // An interrupt's order (#2605), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). "Your
  // captive" is a personnel in the player's brig (Other Important Rules › Brig and Captives, p. 14), any personnel
  // there, as Face Off's cost reads it. The player picks one; each unstopped personnel the player commands with the skill
  // Intelligence gains its printed skills, each at its level, until `nextTurn`, the end of the
  // player's turn on this table. With no captive it gains none. "Only one copy … each turn" is a limit of every copy.
  ordered(
    {
      text: "Choose one of your captives. Each of your Intelligence personnel gains that captive's skills until the end of your turn.",
      cost: [],
      limit: ONE_COPY_EACH_TURN,
      steps: [
        {
          kind: 'modify',
          of: { kind: 'commandedPersonnel', test: [{ types: ['personnel'], skills: ['intelligence'] }] },
          changes: {},
          gainsSkillsOf: { source: { kind: 'brig' }, text: 'one of your captives' },
          text: "each of your Intelligence personnel gains that captive's skills until the end of your turn",
        },
      ],
    },
    "You may play only one copy of this interrupt each turn. Order - Choose one of your captives. Each of your Intelligence personnel gains that captive's skills until the end of your turn.",
  ),
]);
