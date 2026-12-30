import { defineCard } from '../model';
import { tableCondition } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { commands } from '../../tableView';

export default defineCard('U.S.S. Enterprise-D Humanitarian Envoy', [
  // (#2873) Only the player's half is modelled, as Common Ground's: "each player may place …" gives the bot no part,
  // since an opponent's hand is out of scope (#1758). "Yours must be a [Fed][DS9] personnel": the player may place one
  // Federation personnel with the [DS9] icon from hand on a headquarters mission where it could be played, or none. A
  // place is no play (Glossary › play and place, p. 18), so no cost is paid.
  whenPlayed(
    'When you play this ship, if you command three [Baj] personnel, each player may place a personnel from hand on a headquarters mission where he or she could be played. (Yours must be a [Fed][DS9] personnel.)',
    {
      steps: [
        {
          kind: 'place',
          of: {
            kind: 'fromHand',
            count: 1,
            upTo: true,
            test: [{ types: ['personnel'], affiliations: ['federation'], icons: ['[ds9]'] }],
            text: 'a [Fed][DS9] personnel',
          },
          to: { kind: 'headquarters', whereCouldBePlayed: true },
        },
      ],
      condition: tableCondition(
        commands({ of: 'personnel', unstopped: true, affiliation: 'bajoran' }, 'three [Baj] personnel', {
          min: 3,
          text: 'you command three [Baj] personnel',
        }),
      ),
      text: 'You may place a [Fed][DS9] personnel from hand on a headquarters mission where it could be played. (The opponent places none on the solo table.)',
    },
  ),
]);
