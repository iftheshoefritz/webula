import { download, shuffle } from '../../effectSteps';
import { toPlay } from '../../modifiers/builders';
import { type Condition, commands } from '../../tableView';
import { commandedPersonnel } from '../../costModels/titles/commanded';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { ordered } from '../effectAbilities';

// Sensor Sweep's play requirement (#2603): an unstopped personnel with the skill Astrometrics.
const SENSOR_SWEEP_REQUIREMENT: Condition = commands(commandedPersonnel({ skill: 'astrometrics' }), 'an Astrometrics personnel', {
  text: 'you must command an Astrometrics personnel',
});

export default defineCard('Sensor Sweep', [
  // The play requirement (#2603): the rule check warns on a play without it, and the order shows it as its condition.
  modifier('To play this interrupt, you must command an Astrometrics personnel.', PLAYED, toPlay(SENSOR_SWEEP_REQUIREMENT)),
  // An interrupt's order (#2603), as Coordinated Attack's: its use plays it, then the download into the hand and its
  // shuffle (Play and Draw Cards › Important Game Terms, p. 9).
  ordered({
    text: 'Download a Pursuit card.',
    cost: [],
    condition: { kind: 'table', ...SENSOR_SWEEP_REQUIREMENT },
    steps: [download(1, 'a Pursuit card', [{ keywords: ['pursuit'] }]), shuffle()],
  }),
]);
