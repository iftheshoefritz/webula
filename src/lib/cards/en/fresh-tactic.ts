import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { download, shuffle } from '../../effectSteps';
import { ordered } from '../effectAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { type Condition, commands } from '../../tableView';

// Fresh Tactic's play requirement (#2603): three unstopped Guls, the keyword of the card data.
const FRESH_TACTIC_REQUIREMENT: Condition = commands(commandedPersonnel({ keyword: 'gul' }), 'Guls', {
  min: 3,
  text: 'you must command three Guls',
});

export default defineCard('Fresh Tactic', [
  // The play requirement (#2603): the rule check warns on a play without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must command three Guls.', PLAYED, toPlay(FRESH_TACTIC_REQUIREMENT)),
  // An interrupt's order (#2603), as Coordinated Attack's: its use plays it, then the download into the hand and its
  // shuffle (Play and Draw Cards › Important Game Terms, p. 9).
  ordered({
    text: 'Download a Capture or Punishment card.',
    cost: [],
    condition: { kind: 'table', ...FRESH_TACTIC_REQUIREMENT },
    steps: [download(1, 'a Capture or Punishment card', [{ keywords: ['capture', 'punishment'] }]), shuffle()],
  }),
]);
