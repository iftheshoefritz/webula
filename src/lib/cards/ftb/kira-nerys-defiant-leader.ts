import { defineCard } from '../model';
import { destroyEvent } from '../../effectSteps';
import { whenPlayed } from '../effectAbilities';
import { missions } from '../../tableView';

export default defineCard('Kira Nerys Defiant Leader', [
  // (#2873) "If you command [HQ] {Bajor}": a headquarters mission of the card title Bajor, as Opaka Collaborator reads
  // it. The destroy takes one event in play the player picks, on the solo table one of the player's own; with none in
  // play it has no effect (Glossary › actions › Effects, p. 15). Her second clause, "When an opponent plays an
  // interrupt, …", is not modelled: the solo table has no opponent's interrupt (#1758).
  whenPlayed('When you play this personnel, if you command [HQ] {Bajor}, you may destroy an event.', {
    steps: [destroyEvent({ may: true })],
    condition: {
      kind: 'table',
      holds: (r) => missions(r, { headquarters: true, titled: 'Bajor' }).length > 0,
      text: () => 'you command [HQ] Bajor',
    },
    text: 'You may destroy an event.',
  }),
]);
