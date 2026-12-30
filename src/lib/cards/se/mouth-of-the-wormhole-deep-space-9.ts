import { rowAt } from '../../modifiers/builders';
import type { MoveContext } from '../../modifiers/model';
import { rowQuadrant } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, ABOUT_TO_MOVE } from '../modifierAbilities';
import { printedHeadquartersRule } from '../placeAbilities';

const quadrant = (c: { row: any }) => rowQuadrant(c.row);

export default defineCard('Mouth of the Wormhole Deep Space 9', [
  printedHeadquartersRule('You may play [DS9] cards, [NA] cards, and equipment at this mission.'),
  modifier(
    'When any player is about to move a ship between this mission and a [GQ] mission, do not add 2 to the span total of those missions.',
    ABOUT_TO_MOVE,
    rowAt('moveMission', 'move', {
      quadrantWaiver: ({ source, from, to }: MoveContext) => quadrant(from.id === source.id ? to : from) === 'g',
    }),
  ),
]);
