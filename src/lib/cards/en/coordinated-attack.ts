import { toPlay } from '../../modifiers/builders';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { download, shuffle } from '../../effectSteps';
import { ordered } from '../effectAbilities';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { type Condition, commands } from '../../tableView';

// Coordinated Attack's play requirement (#2403): three unstopped [Kli] personnel with the skill Officer.
const COORDINATED_ATTACK_REQUIREMENT: Condition = commands(
  commandedPersonnel({ affiliation: 'klingon', skill: 'officer' }),
  '[Kli] Officer personnel',
  {
    min: 3,
    text: 'you must command three [Kli] Officer personnel',
  },
);

export default defineCard('Coordinated Attack', [
  // The play requirement (#2403): the rule check warns on a play without it, and the order shows it as its condition.
  // "Officer" is a skill of the card data.
  modifier('To play this interrupt, you must command three [Kli] Officer personnel.', PLAYED, toPlay(COORDINATED_ATTACK_REQUIREMENT)),
  // An interrupt's order (#2403), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10: "This
  // includes playing interrupts"), then the download, into the hand as every download of the table, and its shuffle.
  ordered({
    text: 'Download an Assault or Maneuver card.',
    cost: [],
    condition: { kind: 'table', ...COORDINATED_ATTACK_REQUIREMENT },
    steps: [download(1, 'an Assault or Maneuver card', [{ keywords: ['assault', 'maneuver'] }]), shuffle()],
  }),
]);
