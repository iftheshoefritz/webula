import { defineCard } from '../model';
import { mustCommand } from '../modifierAbilities';
import { resolvedAs } from '../effectAbilities';

export default defineCard('Common Ground', [
  mustCommand('event', 3, '[TNG]'),
  // (#2547) Only the player's part is modelled: "Starting with the player to your left, each player may place …" gives
  // the bot no part, since an opponent's personnel are out of scope (#1758). "Yours must be a [TNG] personnel": the
  // player may place one [TNG] personnel from hand on a headquarters mission where it could be played, or none. A
  // place is no play (Glossary › play and place, p. 18), so no cost is paid.
  resolvedAs(
    'Starting with the player to your left, each player may place a personnel from hand on a headquarters mission where that personnel could be played. (Yours must be a [TNG] personnel.) Destroy this event.',
    [
      {
        kind: 'place',
        of: { kind: 'fromHand', count: 1, upTo: true, test: [{ types: ['personnel'], icons: ['[tng]'] }], text: 'a [TNG] personnel' },
        to: { kind: 'headquarters', whereCouldBePlayed: true },
      },
    ],
  ),
]);
