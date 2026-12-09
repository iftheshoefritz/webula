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
 */
export function coverOf(branch: RequirementBranch, pool: readonly number[], skill: (k: number, i: number) => number, options: CoverOptions = {}): CoverUse[] {
  const need = branch.skills.slice();
  const users: CoverUse[] = [];
  const level = (k: number, i: number) => (options.oneSkillEach ? Math.min(1, skill(k, i)) : skill(k, i));
  while (need.some((n) => n > 0)) {
    let best = -1;
    let bestCover = 0;
    for (const k of pool) {
      if (users.some((u) => u.k === k)) continue;
      let cover = 0;
      for (let i = 0; i < need.length; i++) cover += Math.min(need[i], level(k, i));
      if (options.oneSkillEach) cover = Math.min(1, cover);
      if (cover > bestCover) [best, bestCover] = [k, cover];
    }
    if (best < 0) break;
    const skills: number[] = [];
    for (let i = 0; i < need.length; i++) {
      if (options.oneSkillEach && skills.length) break;
      const provided = Math.min(need[i], level(best, i));
      if (provided <= 0) continue;
      skills.push(i);
      need[i] -= provided;
    }
    users.push({ k: best, skills });
  }
  return users;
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
