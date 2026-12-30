// The attribute readers (#1664): a personnel's Integrity, Cunning and Strength, and a ship's Weapons and
// Shields, on the table as it stands. The cards whose game text changes them are modifier rows of
// `src/lib/modifiers` (#1887), one or more per title less its version suffix (`cardTitleOf`), and
// `attributeOf` evaluates them over the table view. A module with no import of `tableReducer.ts` but its
// types, so `MissionRow` can read it without loading the reducer.

import { ATTRIBUTE_QUANTITIES, attributeOf, modifierTitles, tableCountsGain } from '../../../lib/modifiers';
import type { CardInstance, TableState } from './tableReducer';
import { titleKeyOf } from './rangeModels';
import { modifierCardOf, type TableRead, tableReadOf } from './tableView';

// What the attribute readers are given of the table as it stands (#1667): the mission slots with their
// away teams and ships, the core, the hand, the discard pile, the brig (#1684), the score and the Range used.
// The readers build the table view of it once (#1878), and the modifier rows read the view.
// The attempt carries the changes an ability made for the rest of it (#1835).
export type AttributeTable = Pick<TableState, 'missions' | 'core' | 'hand' | 'discard' | 'brig' | 'score' | 'rangeUsed'> &
  Partial<Pick<TableState, 'attempt' | 'turnTimed' | 'completions' | 'effect'>>;

export interface PersonnelAttributes {
  integrity: number;
  cunning: number;
  strength: number;
}

export interface ShipAttributes {
  weapons: number;
  shields: number;
}

/**
 * The titles with a modifier row of a personnel's attributes or a ship's Weapons or Shields, by title lowercased:
 * a read-only index of the rows (#1887), the personnel's own gains of attributes the table counts too (#2110).
 */
export const ATTRIBUTE_REGISTRY: ReadonlyMap<string, { title: string }> = modifierTitles(
  ATTRIBUTE_QUANTITIES,
  (r) => r.changes.selfGain?.attrs !== undefined && tableCountsGain(r.changes.selfGain),
);

/** The attribute title of a card, by its title less the version suffix, or undefined for a title with no row. */
export const attributeModelOf = (card: CardInstance | null | undefined): { title: string } | undefined =>
  card ? ATTRIBUTE_REGISTRY.get(titleKeyOf(card)) : undefined;

// A personnel's Integrity, Cunning and Strength on the table as it stands (#1664): the printed values
// plus every modifier row that applies, each never below 0.
export function personnelAttributesOnTable(table: AttributeTable, p: CardInstance): PersonnelAttributes {
  return personnelAttributesOf(tableReadOf(table), p);
}

// A personnel's attributes on the table that `read` holds (#1878): `attributesOnTableOf`
// reads every card from one view.
export function personnelAttributesOf(read: TableRead, p: CardInstance): PersonnelAttributes {
  const target = modifierCardOf(p);
  return {
    integrity: attributeOf(read.view, target, 'integrity'),
    cunning: attributeOf(read.view, target, 'cunning'),
    strength: attributeOf(read.view, target, 'strength'),
  };
}

// A ship's Weapons and Shields on the table as it stands (#1664): the printed values plus every
// modifier row that applies, each never below 0.
export function shipAttributesOnTable(table: AttributeTable, ship: CardInstance): ShipAttributes {
  return shipAttributesOf(tableReadOf(table), ship);
}

// A ship's Weapons and Shields on the table that `read` holds (#1878).
export function shipAttributesOf(read: TableRead, ship: CardInstance): ShipAttributes {
  const target = modifierCardOf(ship);
  return { weapons: attributeOf(read.view, target, 'weapons'), shields: attributeOf(read.view, target, 'shields') };
}
