import { rowAt, shipAttributes, attributes } from '../../modifiers/builders';
import { vornCrewed, isPersonnel, hasSkill, hereAt } from '../../modifiers/words';
import { defineCard } from '../model';
import { modifier, WHILE } from '../modifierAbilities';

// "While your three [Kli] Treachery personnel are aboard" (I.K.S. Vorn Ship of Traitors).
const VORN = 'While your three [Kli] Treachery personnel are aboard,';

export default defineCard('I.K.S. Vorn Ship of Traitors', [
  modifier(
    `${VORN} this ship is attributes +2.`,
    WHILE,
    rowAt(
      'self',
      'self',
      shipAttributes(({ source }) => (vornCrewed(source) ? 2 : 0)),
    ),
  ),
  // At this mission: the away team and the crews of the ships here, as #1664 reads it, the three aboard too.
  modifier(
    `${VORN} each of your Treachery personnel at this mission is attributes +1.`,
    WHILE,
    rowAt(
      'shipRow',
      'any',
      attributes(({ view, source, slot, target }) =>
        isPersonnel(target) && hasSkill(target, 'treachery') && vornCrewed(source) && hereAt(view, slot!.index, target) ? 1 : 0,
      ),
    ),
  ),
]);
