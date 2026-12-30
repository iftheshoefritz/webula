import { defineCard } from '../model';
import { downloadEach, shuffle } from '../../effectSteps';
import { resolvedAs } from '../effectAbilities';

// Call of the Nagus (#2538): "placed beneath your Ferenginar".
const BENEATH_FERENGINAR = { kind: 'beneathMission', title: 'Ferenginar' } as const;

export default defineCard('Call of the Nagus', [
  // "Download three [Fer] personnel. Choose an opponent to select two of those personnel to be placed beneath your
  // Ferenginar (discard them if you do not command Ferenginar). Then place the other personnel in your hand." (#2538)
  // The selection is the opponent's; on the solo table the player makes it, by the order of the pick, and the log says
  // so (`forOpponent`). The first two cards go beneath the first slot of the player's mission titled Ferenginar, or to
  // the discard pile with none (`otherwise`); the third into the hand. The stage shuffles the deck (Play and Draw Cards
  // › Important Game Terms, p. 9). The resolve sends the event to the discard pile.
  resolvedAs(
    'Download three [Fer] personnel. Choose an opponent to select two of those personnel to be placed beneath your Ferenginar (discard them if you do not command Ferenginar). Then place the other personnel in your hand. Destroy this event.',
    [
      downloadEach(
        3,
        'three [Fer] personnel',
        [{ types: ['personnel'], affiliations: ['ferengi'] }],
        [
          { to: BENEATH_FERENGINAR, otherwise: { kind: 'discardPile' } },
          { to: BENEATH_FERENGINAR, otherwise: { kind: 'discardPile' } },
          { to: { kind: 'hand' } },
        ],
        'the opponent selects (you, on the solo table): the first two beneath your Ferenginar, or discarded without it; the third into your hand',
        { forOpponent: true },
      ),
      shuffle(),
    ],
  ),
]);
