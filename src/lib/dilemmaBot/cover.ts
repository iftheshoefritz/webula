import type { RequirementBranch } from './requirements';

// The cover of a requirement (#2262): which personnel provide which skills. "A personnel "uses" one of his or her
// skills: When meeting a mission or dilemma requirement" (Glossary › skills, p. 19), and "You may use the same
// personnel to provide more than one skill. You meet an attribute requirement by totaling all your personnel remaining
// in the attempt." (Execute Orders › Checking Mission Requirements, p. 12): only the skills are assigned to personnel,
// so the attribute part of a branch adds no user. The bot's `PlayState.skillUsers` and the table's completion read
// this one function, each with its own skill levels.

/** One personnel of a cover: its index into the pool's profiles, and the skill indexes it provides. */
export interface CoverUse {
  k: number;
  skills: number[];
}

export interface CoverOptions {
  /** "Each personnel may use no more than one skill" (Urgency, #2263): each user provides one level of one skill. */
  oneSkillEach?: boolean;
}

/**
 * The fewest personnel of `pool`, chosen greedily in pool order, whose skills cover the skills of `branch`, each with
 * the skills it provides, bounded by what the branch still needed. `skill(k, i)` is the level of skill `i` of `k`. A
 * pool that cannot cover the branch gives the users that cover what it can.
 *
 * With `oneSkillEach` (Urgency, #2263) each user provides one level of one skill, so the cover is a matching of the
 * branch's skill levels to personnel: an augmenting path finds the largest, so a pool that can meet the branch under the
 * limit always does, where a greedy pick could take the one personnel a rarer skill needed. The users keep pool order.
 */
export function coverOf(
  branch: RequirementBranch,
  pool: readonly number[],
  skill: (k: number, i: number) => number,
  options: CoverOptions = {},
): CoverUse[] {
  if (options.oneSkillEach) return matchedCover(branch, pool, skill);
  const need = branch.skills.slice();
  const users: CoverUse[] = [];
  while (need.some((n) => n > 0)) {
    let best = -1;
    let bestCover = 0;
    for (const k of pool) {
      if (users.some((u) => u.k === k)) continue;
      let cover = 0;
      for (let i = 0; i < need.length; i++) cover += Math.min(need[i], skill(k, i));
      if (cover > bestCover) [best, bestCover] = [k, cover];
    }
    if (best < 0) break;
    const skills: number[] = [];
    for (let i = 0; i < need.length; i++) {
      const provided = Math.min(need[i], skill(best, i));
      if (provided <= 0) continue;
      skills.push(i);
      need[i] -= provided;
    }
    users.push({ k: best, skills });
  }
  return users;
}

// The one-skill cover: each level a branch needs is a slot, and each personnel fills at most one slot of a skill it has.
function matchedCover(branch: RequirementBranch, pool: readonly number[], skill: (k: number, i: number) => number): CoverUse[] {
  const slots = branch.skills.flatMap((n, i) => Array.from({ length: Math.max(0, n) }, () => i));
  const slotOf = new Map<number, number>();
  const assign = (s: number, seen: Set<number>): boolean => {
    for (const k of pool) {
      if (seen.has(k) || skill(k, slots[s]) <= 0) continue;
      seen.add(k);
      const other = slotOf.get(k);
      if (other === undefined || assign(other, seen)) {
        slotOf.set(k, s);
        return true;
      }
    }
    return false;
  };
  slots.forEach((_, s) => assign(s, new Set()));
  return pool.flatMap((k) => (slotOf.has(k) ? [{ k, skills: [slots[slotOf.get(k)!]] }] : []));
}

/** Whether the users of `cover` provide every skill level of `branch`. */
export function coverMeets(
  branch: RequirementBranch,
  cover: readonly CoverUse[],
  skill: (k: number, i: number) => number,
  options: CoverOptions = {},
): boolean {
  const have = branch.skills.map(() => 0);
  for (const u of cover) for (const i of u.skills) have[i] += options.oneSkillEach ? 1 : skill(u.k, i);
  return branch.skills.every((n, i) => have[i] >= n);
}

/**
 * The first branch whose attributes the summed `attrs` meet and whose skills the personnel of `pool` cover under
 * `options`: `metBranch` for a check under Urgency's limit (#2263), where summed skills overstate what the pool provides.
 */
export function metBranchCovered(
  branches: RequirementBranch[],
  attrs: number[],
  pool: readonly number[],
  skill: (k: number, i: number) => number,
  options: CoverOptions,
): RequirementBranch | undefined {
  return branches.find(
    (b) =>
      [0, 1, 2].every((a) => b.attrs[a] < 0 || attrs[a] > b.attrs[a]) && coverMeets(b, coverOf(b, pool, skill, options), skill, options),
  );
}

/** The first branch the summed skills and attributes meet, or undefined. */
export function metBranch(branches: RequirementBranch[], skills: number[], attrs: number[]): RequirementBranch | undefined {
  outer: for (const b of branches) {
    for (let i = 0; i < skills.length; i++) if (skills[i] < b.skills[i]) continue outer;
    for (let a = 0; a < 3; a++) if (b.attrs[a] >= 0 && !(attrs[a] > b.attrs[a])) continue outer;
    return b;
  }
  return undefined;
}
