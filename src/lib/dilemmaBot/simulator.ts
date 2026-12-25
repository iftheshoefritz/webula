import {
  AttemptedMission,
  AttributeMeet,
  BotTableFacts,
  PartnerTraits,
  countedGainOf,
  gainCountOf,
  PersonnelGain,
  SkillLoss,
  gainHoldsAt,
  overcomesNeeded,
  passesPartnerTest,
  type PartnerRequirement,
  personnelGainsOf,
  personnelLossOf,
  tableConditionHolds,
} from './gains';
import { BOT_SKILLS, RequirementPersonnel, SKILL_INDEX } from './requirements';
import { rowCardTitleOf } from '../cardTitle';

// The personnel of the dilemma bot (#1282, #1287): each attempting card as the profiles the pile
// bot's play reads (`pile/play.ts`), the partner gains settled against the group, and the seeded
// random of every play.

/**
 * `attrs` and `skills` are the dilemma profile: what every check of a dilemma reads, with the gains
 * "while this personnel is facing a dilemma" (#1349) and "while … attempting a mission" (#1350).
 * `requirementProfile` is what the mission-requirements check after the last dilemma reads: the base
 * and the "attempting" gains.
 */
export interface BotPersonnel {
  name: string;
  cost: number;
  /** Integrity, Cunning, Strength. */
  attrs: [number, number, number];
  /** The level of each skill, indexed as `BOT_SKILLS`. Honor is a skill in the card data. */
  skills: number[];
  /** The requirements profile. Absent means the same as the dilemma profile. */
  requirementProfile?: RequirementPersonnel;
  /** The printed traits a partner test of another personnel reads (#1356). */
  traits?: PartnerTraits;
  /** The gains that need a partner and hold at the attempted mission: `withPartnerGains` settles them. */
  partnerGains?: PersonnelGain[];
  /** The gains it gives the others present that pass a test (#2966), holding at the attempted mission: `partnerGroupOf` gives them. */
  grants?: PersonnelGain[];
  /**
   * Its gains while facing a dilemma that requires one of some skills (#2973, `PersonnelGain.dilemmaRequires`), holding at
   * the attempted mission: in neither profile, as the play settles each against the dilemma faced.
   */
  dilemmaGains?: PersonnelGain[];
  /** The attribute requirements it lets the group meet with another attribute at the attempted mission (#3020). */
  attributeMeets?: AttributeMeet[];
  /** Its gains that hold once the attempt has overcome `after` more dilemmas (#2826), in neither profile until then. */
  overcomeGains?: { gain: PersonnelGain; after: number }[];
}

/** The profile of `p` that the mission-requirements check reads. */
export function requirementProfileOf(p: BotPersonnel): RequirementPersonnel {
  return p.requirementProfile ?? p;
}

/** The player's choice in Chula: Pick One to Save Two. */
export type PlayerChoice = 'best' | 'random';

/** A partner gain that some partners of the group can meet, as plain numbers for `playPileStack`. */
export interface LivePartnerGain {
  skills: number[];
  attrs: [number, number, number];
  /** `'attempting'`: it counts in the requirement profile too. `'facing'`: in the dilemma profile only. */
  attempting: boolean;
  /** The indexes into `PileAttempt.personnel` of the partners that pass its test. */
  partners: number[];
  count: number;
  /** The dilemmas the attempt must overcome before it holds (#2826, `MissionCondition.minBeneath`). */
  afterOvercome?: number;
  /** One attribute added to another after the other gains (#2826, `PersonnelGain.adds`). */
  adds?: PersonnelGain['adds'];
  /** Every skill is 0 while it holds, after the other gains (#2838), `PersonnelGain.noSkills`. */
  noSkills?: true;
  /** The other requirements that must hold too (#2824), `PartnerRequirement.and`. */
  and?: PartnerCount[];
}

/** The members of the group that pass a partner requirement, by index, and how many of them it needs. */
export interface PartnerCount {
  partners: number[];
  count: number;
  and?: PartnerCount[];
}

/** A personnel of `PileAttempt.personnel` with partner gains, and its profiles without them. */
export interface LivePartnerProfile {
  personnel: number;
  base: Profile;
  baseRequirement: Profile;
  gains: LivePartnerGain[];
}

export type Rand = () => number;

/** mulberry32: a small seeded PRNG, so a play can be repeated. */
export function seededRandom(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Profile {
  skills: number[];
  attrs: [number, number, number];
}

function addGain(profile: Profile, gain: PersonnelGain) {
  // A lost level (#2837) takes one the personnel has: never below none.
  gain.skills.forEach((level, i) => (profile.skills[i] = level < 0 ? Math.max(0, profile.skills[i] + level) : profile.skills[i] + level));
  gain.attrs.forEach((delta, i) => (profile.attrs[i] += delta));
  if (gain.adds) profile.attrs[gain.adds.to] += profile.attrs[gain.adds.from];
}

const listOf = (value: string | number | undefined, separator: string) =>
  String(value ?? '')
    .toLowerCase()
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean);

/** The fields of a card row that `partnerTraitsOf` reads. */
export interface TraitsRow {
  name: string;
  /** The card title (#1971); a row with none reads its name less the version suffix. */
  title?: string;
  skills?: string | number;
  affiliation?: string | number;
  species?: string | number;
  keywords?: string | number;
  icons?: string | number;
  unique?: string | number;
  cost?: string | number;
  /** Whether the personnel is aboard the ship it is the Commander of (#2973, `PartnerTraits.commandsItsShip`). */
  commandsItsShip?: boolean;
}

/** The levels of the printed skills of a card row, indexed as `BOT_SKILLS`. */
function baseSkillsOf(text: string | number | undefined): number[] {
  const skills = new Array(BOT_SKILLS.length).fill(0);
  const pattern = /(\d+\s+)?([a-z]+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(String(text ?? '').toLowerCase())) !== null) {
    const i = SKILL_INDEX[match[2]];
    if (i !== undefined) skills[i] += match[1] ? parseInt(match[1], 10) : 1;
  }
  return skills;
}

/** The printed traits of a card row that a `PartnerTest` reads: a partner's, or a discard pile card's. */
export function partnerTraitsOf(card: TraitsRow, skills: number[] = baseSkillsOf(card.skills)): PartnerTraits {
  return {
    name: card.name.toLowerCase(),
    cardTitle: rowCardTitleOf(card),
    affiliation: String(card.affiliation ?? '').toLowerCase(),
    species: listOf(card.species, '/'),
    keywords: listOf(card.keywords, '.'),
    icons:
      String(card.icons ?? '')
        .toLowerCase()
        .match(/\[[a-z0-9]+\]/g) ?? [],
    skills,
    unique: String(card.unique ?? '').toLowerCase() === 'y',
    printedCost: Number(card.cost) || 0,
    ...(card.commandsItsShip ? { commandsItsShip: true } : {}),
  };
}

/**
 * A personnel of the card data (lowercased by `parseCardData`) as the bot reads it, attempting
 * `mission` (`attemptedMissionOf`). With no mission, only the gains with no mission condition count.
 * A gain that needs a partner is kept in `partnerGains`, not counted: only `withPartnerGains`, which
 * sees the group, counts it. A gain with a table condition counts while the condition holds on the
 * table of `facts` (#1352); with no facts, the dilemma lab's case, it always counts. While the condition
 * of a skill loss holds on the same terms (#1360), every skill is 0 in both profiles and the gains of
 * the loss's next ability do not count; `traits` keep the printed skills. With no facts the lab assumes
 * the loss holds, unless `lossSuspended`: the lab sets it where a keyword change in force for the deck
 * suspends the loss (`lossSuspendedBy`, #1363, #2111), so the loss does not apply while every other table
 * condition still holds. A row that carries `gains` and `loss`, the lab's, already projected from the card's
 * definition (#2111), is read as it is; any other row's are read from its definition.
 */
export function botPersonnelOf(
  card: TraitsRow & {
    originalName?: string;
    cost: string | number;
    integrity: string | number;
    cunning: string | number;
    strength: string | number;
    skills: string | number;
    gains?: PersonnelGain[];
    loss?: SkillLoss | null;
  },
  mission?: AttemptedMission,
  facts?: BotTableFacts,
  lossSuspended = false,
): BotPersonnel {
  const skills = baseSkillsOf(card.skills);
  const attrs: [number, number, number] = [Number(card.integrity) || 0, Number(card.cunning) || 0, Number(card.strength) || 0];
  // Both profiles are built here, once, never per play: `choosePileStack` plays one attempt thousands of times.
  const facing = { skills: skills.slice(), attrs: [...attrs] as [number, number, number] };
  const requirement = { skills: skills.slice(), attrs: [...attrs] as [number, number, number] };
  const partnerGains: PersonnelGain[] = [];
  const grants: PersonnelGain[] = [];
  const dilemmaGains: PersonnelGain[] = [];
  const attributeMeets: AttributeMeet[] = [];
  const overcomeGains: { gain: PersonnelGain; after: number }[] = [];
  const loss = card.loss !== undefined ? card.loss : personnelLossOf(card);
  // A loss with a partner is settled by the group step (#2838), as a partner gain.
  if (loss?.partner)
    partnerGains.push({ condition: 'attempting', partner: loss.partner, skills: skills.map(() => 0), attrs: [0, 0, 0], noSkills: true });
  const lost = !!loss?.table && !lossSuspended && tableConditionHolds(loss.table, facts);
  if (lost) for (const profile of [facing, requirement]) profile.skills.fill(0);
  for (const gain of card.gains ?? personnelGainsOf(card)) {
    if (lost && loss!.nextAbility && gain.nextAbility) continue;
    const after = overcomesNeeded(gain, mission);
    if (after && gainHoldsAt(gain, { ...mission, beneath: undefined }) && !(gain.table && !tableConditionHolds(gain.table, facts))) {
      overcomeGains.push({ gain, after });
      continue;
    }
    if (!gainHoldsAt(gain, mission) || (gain.table && !tableConditionHolds(gain.table, facts))) continue;
    if (gain.meets) {
      attributeMeets.push(gain.meets);
      continue;
    }
    if (gain.grant) {
      grants.push(gain);
      continue;
    }
    if (gain.dilemmaRequires) {
      dilemmaGains.push(gain);
      continue;
    }
    if (gain.partner || gain.per?.count === 'partners') {
      partnerGains.push(gain);
      continue;
    }
    const counted = gain.per ? countedGainOf(gain, gainCountOf(gain.per, mission, facts)) : gain;
    for (const profile of gain.condition === 'attempting' ? [facing, requirement] : [facing]) addGain(profile, counted);
  }
  return {
    name: card.originalName ?? card.name,
    cost: Number(card.cost) || 0,
    attrs: facing.attrs,
    skills: facing.skills,
    requirementProfile: requirement,
    traits: partnerTraitsOf(card, skills),
    ...(partnerGains.length ? { partnerGains } : {}),
    ...(grants.length ? { grants } : {}),
    ...(dilemmaGains.length ? { dilemmaGains } : {}),
    ...(attributeMeets.length ? { attributeMeets } : {}),
    ...(overcomeGains.length ? { overcomeGains } : {}),
  };
}

/** A gain of `group[personnel]` that needs `count` partners, and the other members that pass its test. */
export interface PartnerGainEntry {
  personnel: number;
  gain: PersonnelGain;
  /** The indexes of the other members of the group that pass one of the gain's partner tests. */
  partners: number[];
  count: number;
  and?: PartnerCount[];
  /** The dilemmas to overcome first (#2826). */
  afterOvercome?: number;
}

/** The **other** members of `group` that pass `need` (#1356) for its member `k`, never `k` itself. */
export function partnerCountOf(group: ReadonlyArray<BotPersonnel>, k: number, need: PartnerRequirement): PartnerCount {
  const partners: number[] = [];
  group.forEach((other, j) => {
    if (j !== k && other.traits && need.anyOf.some((test) => passesPartnerTest(test, other.traits!))) partners.push(j);
  });
  return { partners, count: need.count, ...(need.and ? { and: need.and.map((n) => partnerCountOf(group, k, n)) } : {}) };
}

/** Whether enough of the partners of `c` are among `present`, 1 for each member there. */
export function partnersPresent(c: PartnerCount, present: ArrayLike<number>): boolean {
  let count = 0;
  for (const j of c.partners) count += present[j];
  return count >= c.count && (!c.and || c.and.every((n) => partnersPresent(n, present)));
}

/**
 * The group step (#1356): each partner gain of each personnel of `group`, with the indexes of the
 * **other** members that pass its test. A personnel is never its own partner. All the string matching
 * of a partner test happens here, once per group, never in `playPileStack`.
 */
export function partnerGainEntriesOf(group: ReadonlyArray<BotPersonnel>): PartnerGainEntry[] {
  const entries: PartnerGainEntry[] = [];
  group.forEach((p, k) => {
    for (const gain of p.partnerGains ?? []) {
      if (!gain.partner) continue;
      entries.push({ personnel: k, gain, ...partnerCountOf(group, k, gain.partner) });
    }
  });
  return entries;
}

/**
 * The grants of `group` (#2966): each gain a member gives the others present, as an entry of each member that passes its
 * test, the source too if it passes (never for "each of your other …", #2971), with the source as its one partner. So the gain counts while the source is
 * unstopped, and `playPileStack` takes it away when a dilemma stops the source, as it settles a partner gain.
 */
export function grantEntriesOf(group: ReadonlyArray<BotPersonnel>): PartnerGainEntry[] {
  const entries: PartnerGainEntry[] = [];
  group.forEach((source, s) => {
    for (const gain of source.grants ?? [])
      group.forEach((p, k) => {
        if (gain.grantOthers && k === s) return;
        if (p.traits && passesPartnerTest(gain.grant!, p.traits)) entries.push({ personnel: k, gain, partners: [s], count: 1 });
      });
  });
  return entries;
}

/**
 * The group step (#1356, #1357): `personnel` is `group` with each partner gain whose count of partners
 * is met counted in the profiles its condition names, against the whole group as the attempt starts,
 * every personnel unstopped. `livePartners` keeps, for `playPileStack`, the base profiles and the gains
 * of each personnel with a gain that some partners can meet, so it can settle them again against the
 * unstopped personnel before each dilemma. Call it once per group: the table's `pileAttemptOf` and the
 * lab both do.
 */
export function partnerGroupOf<P extends BotPersonnel>(input: P[]): { personnel: P[]; livePartners?: LivePartnerProfile[] } {
  const group = withCountedPartnerGains(input);
  const everyone = group.map(() => 1);
  const later: PartnerGainEntry[] = group.flatMap((p, personnel) =>
    (p.overcomeGains ?? []).map(({ gain, after }) => ({ personnel, gain, partners: [], count: 0, afterOvercome: after })),
  );
  // An attribute added to another (#2826) counts last: it adds the attribute as the other gains leave it.
  const met = [...partnerGainEntriesOf(group), ...grantEntriesOf(group), ...later]
    .filter((e) => partnersPresent(e, everyone))
    .sort((a, b) => Number(!!a.gain.adds) - Number(!!b.gain.adds));
  if (!met.length) return { personnel: group };
  const out = group.slice();
  const live = new Map<number, LivePartnerProfile>();
  for (const { personnel: k, gain, partners, count, and, afterOvercome } of met) {
    const p = out[k];
    const requirement = requirementProfileOf(p);
    const facing: Profile = { skills: p.skills.slice(), attrs: [...p.attrs] as [number, number, number] };
    const required: Profile = { skills: requirement.skills.slice(), attrs: [...requirement.attrs] as [number, number, number] };
    const attempting = gain.condition === 'attempting';
    if (!afterOvercome) for (const profile of attempting ? [facing, required] : [facing]) addGain(profile, gain);
    out[k] = { ...p, attrs: facing.attrs, skills: facing.skills, requirementProfile: required };

    if (!live.has(k)) {
      const base = requirementProfileOf(group[k]);
      live.set(k, {
        personnel: k,
        base: { skills: group[k].skills.slice(), attrs: [...group[k].attrs] as [number, number, number] },
        baseRequirement: { skills: base.skills.slice(), attrs: [...base.attrs] as [number, number, number] },
        gains: [],
      });
    }
    live.get(k)!.gains.push({
      skills: gain.skills.slice(),
      attrs: [...gain.attrs] as [number, number, number],
      attempting,
      partners,
      count,
      ...(and ? { and } : {}),
      ...(afterOvercome ? { afterOvercome } : {}),
      ...(gain.adds ? { adds: gain.adds } : {}),
      ...(gain.noSkills ? { noSkills: true as const } : {}),
    });
  }
  // A loss of all skills (#2838) comes after every gain ("modifications", 2 and 4, Glossary, p. 18).
  for (const k of live.keys())
    if (live.get(k)!.gains.some((g) => g.noSkills)) for (const profile of [out[k], out[k].requirementProfile!]) profile.skills.fill(0);
  return { personnel: out, livePartners: Array.from(live.values()) };
}

/**
 * `group` with each counted gain of `partners` (#2965) counted in its personnel's profiles: "attributes +1 for each
 * non-Ferengi personnel present (limit +3)", over the other members as the attempt starts, never settled again when one
 * is stopped. A personnel is never its own partner.
 */
function withCountedPartnerGains<P extends BotPersonnel>(group: P[]): P[] {
  if (!group.some((p) => p.partnerGains?.some((g) => g.per?.count === 'partners'))) return group;
  return group.map((p, k) => {
    const counted = (p.partnerGains ?? []).filter((g) => g.per?.count === 'partners');
    if (!counted.length) return p;
    const requirement = requirementProfileOf(p);
    const facing: Profile = { skills: p.skills.slice(), attrs: [...p.attrs] as [number, number, number] };
    const required: Profile = { skills: requirement.skills.slice(), attrs: [...requirement.attrs] as [number, number, number] };
    for (const gain of counted) {
      const anyOf = gain.per!.anyOf ?? [{}];
      const n = group.filter((other, j) => j !== k && other.traits && anyOf.some((test) => passesPartnerTest(test, other.traits!))).length;
      for (const profile of gain.condition === 'attempting' ? [facing, required] : [facing]) addGain(profile, countedGainOf(gain, n));
    }
    return { ...p, attrs: facing.attrs, skills: facing.skills, requirementProfile: required };
  });
}

/** The personnel of `partnerGroupOf(group)`: the partner gains settled as the attempt starts. */
export function withPartnerGains(group: BotPersonnel[]): BotPersonnel[] {
  return partnerGroupOf(group).personnel;
}
