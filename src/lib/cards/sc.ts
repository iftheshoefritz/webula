// The card definitions of SC, by the set of each card's first row in `public/cards_with_processed_columns.txt`.

import { inRegion, isHeadquartersCard, movesBetween, rowAt, subtractWhen } from '../modifiers/builders';
import { hasWholeIcon, rowIsNamed } from '../modifiers/words';
import { commands, type ViewCard } from '../tableView';
import { defineCard, type CardDefinition } from './model';
import { ABOUT_TO_MOVE, modifier } from './modifierAbilities';
import { download, shuffle } from '../effectSteps';
import { triggerRow } from '../triggers/model';
import { firstTurn } from '../triggers/titles/turnStart';
import { triggered } from './actionAbilities';

const isHeadquartersEarth = (c: ViewCard) => isHeadquartersCard(c) && rowIsNamed(c.row, 'earth');

export const SC: CardDefinition[] = [
  defineCard('Memad', [
    // A card in the hand (#2148): its use discards it. "{[HQ] Cardassia Prime}" is the headquarters mission.
    triggered(
      { turn: 'start' },
      triggerRow(
        'At the start of your first turn, if you command {[HQ] Cardassia Prime}, you may discard this card from hand to download an Assault or Maneuver event.',
        'hand',
        { kind: 'turnStarted', where: firstTurn },
        [download(1, 'an Assault or Maneuver event', [{ types: ['event'], keywords: ['assault', 'maneuver'] }]), shuffle()],
        {
          may: true,
          useCost: [{ kind: 'discard', of: { kind: 'thisCard' } }],
          condition: commands({ of: 'missions', titled: 'Cardassia Prime', headquarters: true }, '{[HQ] Cardassia Prime}'),
        },
      ),
    ),
  ]),
  defineCard('Hawk Conn Officer', [
    // "The same region": one Region every non-headquarters mission of the player's slots has.
    modifier(
      'When the [TNG] ship this personnel is aboard is about to move between your {[HQ] Earth} and a non-Region: Sector 001 mission, if all of your non-headquarters missions are in the same region, subtract 2 from the Range required.',
      ABOUT_TO_MOVE,
      rowAt(
        'aboard',
        'move',
        subtractWhen((m) => {
          const regions = m.view.missions.filter((s) => s.card && !isHeadquartersCard(s.card)).map((s) => s.regions);
          return (
            hasWholeIcon(m.ship, '[tng]') &&
            movesBetween(m, isHeadquartersEarth, (c) => !inRegion(c, 'sector 001')) &&
            regions.length > 0 &&
            regions[0].some((r) => regions.every((rs) => rs.includes(r)))
          );
        }, 2),
      ),
    ),
  ]),
];
