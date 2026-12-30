import { defineCard } from '../model';
import { atThisMission } from '../../tableView';
import { usedInAttempt } from '../actionAbilities';

export default defineCard('Lying in Wait', [
  // An interrupt of the hand (#2690), a "When … is about to be randomly selected by a dilemma" response, offered on the
  // faced dilemma before its first action while its play has a random selection of personnel still to make (as
  // Shrouded in Light's is: Execute Orders › Facing Dilemmas, p. 11). "If you command a [Rom] personnel at the same
  // mission": one of the attempted mission, stopped or not, since to command a personnel needs no unstopped one. The
  // use makes the dilemma's next random selection two steps (`excludeThenBotChooses`): the player excludes one eligible
  // personnel, which the Resolve waits for, then the bot chooses the selection's count from the rest. A random order
  // stays random, and the dilemma's other random selections keep their kept roll. An exclusion of the only eligible
  // personnel leaves nobody to choose: "you must perform as much as you can" (Glossary › actions › Effects, p. 15).
  usedInAttempt({
    text: "When a personnel is about to be randomly selected by a dilemma, if you command a [Rom] personnel at the same mission, make the selection as follows instead: the player who commands the eligible personnel excludes one from that selection, then the dilemma's owner chooses from the remaining eligible personnel.",
    label: 'Exclude one, opponent chooses',
    window: 'facingDilemma',
    source: 'hand',
    condition: atThisMission({ unstopped: false, affiliation: 'romulan' }, 'a [Rom] personnel', {
      text: 'you command a [Rom] personnel at the same mission',
    }),
    steps: [{ kind: 'changeSelection', to: 'excludeThenBotChooses' }],
  }),
]);
