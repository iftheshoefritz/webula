import { rowAt } from '../../modifiers/builders';
import { printedOf } from '../../modifiers/words';
import type { TableView } from '../../tableView';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

// "aboard a ship with a printed attribute>8" (Bilana System Evaluate Soliton Wave, #2926): the ship of the attempt at the
// slot `index`, whose printed Range, Weapons or Shields is more than 8. A planet attempt has no ship.
const attemptAboardPrintedOver = (view: TableView, index: number, n: number): boolean => {
  const shipId = view.attempt?.missionIndex === index ? view.attempt.shipId : undefined;
  const ship = shipId === undefined ? undefined : view.missions[index]?.ships.find((s) => s.id === shipId);
  return !!ship && (['range', 'weapons', 'shields'] as const).some((q) => printedOf(ship, q) > n);
};

export default defineCard('Bilana System Evaluate Soliton Wave', [
  // (#2926) Read where the table view builds its missions (`pointsChangeOf`): while the attempt here is aboard a ship
  // whose printed Range, Weapons or Shields is more than 8, the view's points of this mission are 10 more, so the point
  // box and every "worth 40 or more" reader read 40. It ends with the attempt, as the view's `attempt` does. Scoring
  // stays manual. The affiliation line, "Any affiliation (except [Bor]) may attempt this mission.", is not modelled.
  modifier(
    'While your personnel are attempting this mission aboard a ship with a printed attribute>8, this mission is worth 10 more points.',
    WHILE,
    rowAt('mission', 'self', { points: ({ view, slot }) => (attemptAboardPrintedOver(view, slot.index, 8) ? 10 : 0) }),
  ),
]);
