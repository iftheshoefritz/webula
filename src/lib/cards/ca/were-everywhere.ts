import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { defineCard } from '../model';
import { triggered } from '../actionAbilities';
import { killedPersonnelPasses } from '../../triggers/events/personnelRemoved';

export default defineCard("We're Everywhere", [
  // An interrupt (#2637, batch 13b-2 of #2361), offered from the hand when a personnel with the keyword Shape-shifter
  // is killed, read from its printed card in the discard pile. Only a dilemma Resolve's `kill` is a kill on this
  // table. The download goes to the hand and shuffles the deck (Play and Draw Cards › Download, p. 9). "All interrupt
  // response actions are optional." (Glossary › actions › Response actions, p. 15)
  triggered(
    { when: 'killed' },
    triggerRow(
      'When your Shape-shifter is killed, download a Shape-shifter.',
      'hand',
      { kind: 'killed', where: killedPersonnelPasses([{ keywords: ['shape-shifter'] }]) },
      [download(1, 'a Shape-shifter', [{ keywords: ['shape-shifter'] }]), shuffle()],
      { may: true },
    ),
  ),
]);
