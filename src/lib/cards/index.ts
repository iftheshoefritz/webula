// The card definitions (#1997) and the indexes the registries read. One file per set, keyed by the set of the
// card's first row in `public/cards_with_processed_columns.txt`; a new set adds its file to `DEFINITIONS_BY_SET`.
//
// `indexOf(concern)` lists the rows of that concern in definition order: the order of the sets, then of the cards
// in a file, then of the abilities on a card. A registry appends it to its hand-written rows, and the comment
// beside each spread says whether its reader depends on that order.
//
// It imports no registry, only leaf modules (`model.ts` says why).

import { cardTitleOf } from '../cardTitle';
import type { MissionModel } from '../missionModels';
import { openerKindOf, type Ability, type CardDefinition, type Concern, type ConcernIndex, type OpenerKind, type Span, type TimingEvent } from './model';
import { EM } from './em';
import { TITW } from './titw';
import { TM } from './tm';

export * from './model';

/** The definition files, by the set code of the card data's `Set` column. */
export const DEFINITIONS_BY_SET: Readonly<Record<string, readonly CardDefinition[]>> = { TITW, EM, TM };

const keyOf = (name: string): string => cardTitleOf(name).toLowerCase();

/** `definitions`, checked: it throws on two definitions of one title, by `cardTitleOf`, in any case. */
export function checkedDefinitions(definitions: readonly CardDefinition[]): readonly CardDefinition[] {
  const seen = new Set<string>();
  for (const d of definitions) {
    const key = keyOf(d.title);
    if (seen.has(key)) throw new Error(`two card definitions of "${d.title}"`);
    seen.add(key);
  }
  return definitions;
}

export const CARD_DEFINITIONS: readonly CardDefinition[] = checkedDefinitions(Object.values(DEFINITIONS_BY_SET).flat());

/** The rows of a concern, in definition order. The abilities of a mission are grouped into one model per card. */
export function indexOf<C extends Concern>(concern: C, definitions: readonly CardDefinition[] = CARD_DEFINITIONS): ConcernIndex[C][] {
  if (concern === 'mission') {
    const models: MissionModel[] = [];
    for (const d of definitions) {
      const abilities = d.abilities.flatMap((a) => (a.model.concern === 'mission' ? [a.model] : []));
      if (abilities.length) models.push({ title: d.title, label: abilities[0].label, abilities: abilities.map((m) => m.row) });
    }
    return models as ConcernIndex[C][];
  }
  return definitions.flatMap((d) => d.abilities.flatMap((a) => (a.model.concern === concern ? [a.model.row as ConcernIndex[C]] : [])));
}

/** An ability with the title of its card. */
export interface TitledAbility {
  title: string;
  ability: Ability;
}

/**
 * The abilities opened by `kind`, with their card's titles, in definition order. With `key`, only a `when` of that
 * timing event, a `while` during that span, or a `turn` of that end.
 */
export function abilitiesOpenedBy(
  kind: OpenerKind,
  key?: TimingEvent | Span | 'start' | 'end',
  definitions: readonly CardDefinition[] = CARD_DEFINITIONS
): TitledAbility[] {
  const matches = (a: Ability): boolean => {
    if (openerKindOf(a.opens) !== kind) return false;
    if (key === undefined) return true;
    const o = a.opens;
    return ('when' in o && o.when === key) || ('while' in o && o.during === key) || ('turn' in o && o.turn === key);
  };
  return definitions.flatMap((d) => d.abilities.filter(matches).map((ability) => ({ title: d.title, ability })));
}

const BY_TITLE = new Map(CARD_DEFINITIONS.map((d) => [keyOf(d.title), d]));

/** The definition of a card, by its name or whole title, in any case, or undefined. */
export const cardDefinitionOf = (name: string): CardDefinition | undefined => BY_TITLE.get(keyOf(name));
