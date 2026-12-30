// The card definitions (#1997) and the indexes the registries read. A folder per set, keyed by the set of the card's
// first row in `public/cards_with_processed_columns.txt`, holds one file per card, named by `cardSlugOf` (`slug.ts`)
// of its title, and an `index.ts` that lists them (#2265). A helper of one card is in that card's file; one that
// several cards of a set share is in the folder's `shared.ts`. A new card adds its file and its line in the set's
// index; a new set adds its folder to `DEFINITIONS_BY_SET`.
//
// `indexOf(concern)` lists the rows of that concern in definition order: the order of the sets, then of the cards
// in a set's index, then of the abilities on a card. A registry appends it to its hand-written rows, and the comment
// beside each spread says whether its reader depends on that order. The trigger and cost registries sort their rows
// by properties of the abilities instead (`inChipOrder`, `inCostOrder`, #2097), so the order of the sets and of
// each set's index decides only their ties.
//
// It imports no registry, only leaf modules (`model.ts` says why).

import { cardTitleOf } from '../cardTitle';
import type { MissionModel } from '../missionModels';
import {
  openerKindOf,
  type Ability,
  type CardDefinition,
  type Concern,
  type ConcernIndex,
  type OpenerKind,
  type Span,
  type TimingEvent,
} from './model';
import { SET_60S } from './60s';
import { ALPU } from './alpu';
import { ATtS } from './atts';
import { BG } from './bg';
import { BoT } from './bot';
import { CA } from './ca';
import { CL } from './cl';
import { DM } from './dm';
import { EM } from './em';
import { En } from './en';
import { FBtS } from './fbts';
import { FotE } from './fote';
import { FT } from './ft';
import { Ge } from './ge';
import { HaD } from './had';
import { ID } from './id';
import { IMD } from './imd';
import { In } from './in';
import { LD } from './ld';
import { Lineage } from './lineage';
import { MoT } from './mot';
import { ND } from './nd';
import { NE } from './ne';
import { OD } from './od';
import { Ph } from './ph';
import { PP } from './pp';
import { R2 } from './r2';
import { RoF } from './rof';
import { RTS } from './rts';
import { SB } from './sb';
import { SC } from './sc';
import { SE } from './se';
import { SL } from './sl';
import { SOA } from './soa';
import { SW } from './sw';
import { Sym } from './sym';
import { Tapestry } from './tapestry';
import { TITW } from './titw';
import { TM } from './tm';
import { TSOP } from './tsop';
import { TUC } from './tuc';
import { TV } from './tv';
import { US } from './us';
import { VP } from './vp';
import { WNOHGB } from './wnohgb';
import { WYLB } from './wylb';
import { X } from './x';
import { ZH } from './zh';
import { SET_50 } from './50';
import { AoY } from './aoy';
import { Alg } from './alg';
import { CM } from './cm';
import { Ctkr } from './ctkr';
import { RtG } from './rtg';
import { Unity } from './unity';
import { Leg } from './leg';
import { SM } from './sm';
import { CC } from './cc';
import { HT } from './ht';
import { XX } from './xx';
import { DS } from './ds';
import { FTB } from './ftb';
import { QP } from './qp';
import { AR } from './ar';
import { WPAD } from './wpad';

export * from './model';

/** The definitions of each set folder, by the set code of the card data's `Set` column. */
export const DEFINITIONS_BY_SET: Readonly<Record<string, readonly CardDefinition[]>> = {
  '60S': SET_60S,
  ALPU,
  ATtS,
  BG,
  BoT,
  CA,
  CL,
  DM,
  EM,
  En,
  FBtS,
  FotE,
  FT,
  Ge,
  HaD,
  ID,
  IMD,
  In,
  LD,
  Lineage,
  MoT,
  ND,
  NE,
  OD,
  Ph,
  PP,
  R2,
  RoF,
  RTS,
  SB,
  SE,
  SL,
  SOA,
  SW,
  Sym,
  Tapestry,
  TITW,
  TM,
  TSOP,
  TUC,
  TV,
  US,
  VP,
  WNOHGB,
  WYLB,
  X,
  ZH,
  // The sets of #2002. A key of digits comes first among the values of an object, so `'50'` lists before `'60S'`:
  // its one card is a mission, whose readers are by title.
  '50': SET_50,
  AoY,
  Alg,
  CM,
  Ctkr,
  RtG,
  Unity,
  // The sets of #1998.
  SM,
  CC,
  HT,
  XX,
  DS,
  // The sets of #2001.
  FTB,
  QP,
  // The headquarters' rules of #2106.
  AR,
  // The "about to move" span rows of #2154.
  SC,
  // The ship that reads a completion's cover (#2283).
  Leg,
  // Moment of Triumph's order (#2558).
  WPAD,
};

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
      const abilities = d.abilities.flatMap((a) => (a.model?.concern === 'mission' ? [a.model] : []));
      if (abilities.length) models.push({ title: d.title, label: abilities[0].label, abilities: abilities.map((m) => m.row) });
    }
    return models as ConcernIndex[C][];
  }
  return definitions.flatMap((d) => d.abilities.flatMap((a) => (a.model?.concern === concern ? [a.model.row as ConcernIndex[C]] : [])));
}

/** The rows of a concern with their abilities, in definition order (`indexOf`): what a registry sorts its rows by. */
export function abilityRowsOf<C extends Exclude<Concern, 'mission'>>(
  concern: C,
  definitions: readonly CardDefinition[] = CARD_DEFINITIONS,
): { row: ConcernIndex[C]; ability: Ability }[] {
  return definitions.flatMap((d) =>
    d.abilities.flatMap((a) => (a.model?.concern === concern ? [{ row: a.model.row as ConcernIndex[C], ability: a }] : [])),
  );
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
  definitions: readonly CardDefinition[] = CARD_DEFINITIONS,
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
