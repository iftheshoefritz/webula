// Whether a ship is staffed (#2650), the definition of Rulebook › Execute Orders › Order – Move a Ship (p. 10):
// "A ship is staffed when both the following conditions are met:
//  - All the icons in the ship's staffing requirements can be found among your unstopped personnel aboard that ship.
//    Each personnel can contribute only one staffing requirements icon. A personnel with a [Cmd] icon can instead
//    provide a [Stf] icon, but not the other way around.
//  - You have your unstopped personnel of the ship's affiliation aboard that ship."
//
// The table's other readings of "staffed", a crew that holds a personnel, are looser and stay as they are.

import { rowCardTitleOf } from '../../../../lib/cardTitle';
import { staffedByTitleOf } from '../../../../lib/modifiers';
import type { CardInstance } from '../tableReducer';

const iconsOf = (value: unknown): string[] =>
  String(value ?? '')
    .toLowerCase()
    .match(/\[[a-z0-9]+\]/g) ?? [];

// The icons a personnel can provide: its own, and [Stf] for a [Cmd].
const providesOf = (p: CardInstance): Set<string> => {
  const icons = new Set(iconsOf(p.card?.icons));
  if (icons.has('[cmd]')) icons.add('[stf]');
  return icons;
};

// Whether each icon of `needs` finds its own provider among `providers`, one icon each (a bipartite matching, small
// enough to search).
function matches(needs: readonly string[], providers: readonly Set<string>[], used: readonly boolean[] = []): boolean {
  if (!needs.length) return true;
  const [need, ...rest] = needs;
  return providers.some((p, i) => !used[i] && p.has(need) && matches(rest, providers, Object.assign([...used], { [i]: true })));
}

/**
 * Whether `ship` is staffed by its unstopped personnel aboard (Execute Orders, p. 10), or by its own text (#2840): "While your
 * Borg Queen is aboard this ship, it is staffed." A stopped ship cannot use its text (Glossary › stopped, p. 20).
 */
export function isStaffed(ship: CardInstance): boolean {
  const aboard = (ship.crew ?? []).filter((c) => c.card?.type === 'personnel' && !c.stopped);
  const staffedBy = ship.card && !ship.stopped ? staffedByTitleOf(ship.card) : undefined;
  if (staffedBy !== undefined && aboard.some((p) => rowCardTitleOf(p.card!).toLowerCase() === staffedBy)) return true;
  const affiliation = String(ship.card?.affiliation ?? '').toLowerCase();
  if (
    !affiliation ||
    !aboard.some((p) =>
      String(p.card?.affiliation ?? '')
        .toLowerCase()
        .includes(affiliation),
    )
  )
    return false;
  // The [Cmd] icons first, which fewer personnel can provide, for a shorter search.
  const needs = iconsOf(ship.card?.staff).sort((a, b) => Number(b === '[cmd]') - Number(a === '[cmd]'));
  return needs.length <= aboard.length && matches(needs, aboard.map(providesOf));
}
