import { rowAt } from '../../modifiers/builders';
import { hasKeyword, printedOf } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';
import { ritualDraw } from '../effectAbilities';

export default defineCard('Shadows of the Night', [
  ritualDraw(),
  // Every slot of the table is the player's. A set value: `spanOf` applies it before the reductions (#1827).
  modifier(
    "Plays in your core. When the Range required to move a ship to or from its owner's space mission is 4 or less, if that ship is Temporal or costs 3 or more, the Range required becomes 5.",
    ABOUT_TO_MOVE,
    rowAt('core', 'move', {
      span: {
        set: ({ from, to, ship }, total) =>
          total <= 4 &&
          [from, to].some((m) => String(m.row?.missiontype ?? '').toLowerCase() === 's') &&
          (hasKeyword(ship, 'temporal') || printedOf(ship, 'cost') >= 3)
            ? 5
            : total,
      },
    }),
  ),
]);
