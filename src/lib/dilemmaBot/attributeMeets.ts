import { passesPartnerTest, type AttributeMeet } from './gains';
import type { BotPersonnel } from './simulator';

// "While this personnel is attempting a mission, you may meet Integrity requirements with Strength instead." (#3020): an
// attribute requirement, of a dilemma or of the mission, that a personnel of the attempt lets the group meet with another
// total. "You meet an attribute requirement by totaling all your personnel remaining in the attempt" (Rulebook v4, Execute
// Orders › Checking Mission Requirements, p. 12). It is a "may", so the group meets the requirement with the higher of the
// two totals, and the player taps nothing.

/** An `AttributeMeet` of a member of an attempting group, as plain numbers: `source` is that member. */
export interface GroupAttributeMeet {
  source: number;
  /** The attribute required and the attribute that meets it, 0 Integrity, 1 Cunning, 2 Strength. */
  required: number;
  by: number;
  /** For each member, whether its attribute counts. Absent: everyone's. */
  counts?: boolean[];
}

/** The attribute meets of the group `personnel`, or null when none has one: built once per attempt, never per play. */
export function groupAttributeMeetsOf(personnel: ReadonlyArray<BotPersonnel>): GroupAttributeMeet[] | null {
  const out = personnel.flatMap((p, source) =>
    (p.attributeMeets ?? []).map(({ required, by, who }: AttributeMeet): GroupAttributeMeet => ({
      source,
      required,
      by,
      ...(who ? { counts: personnel.map((q) => !!q.traits && passesPartnerTest(who, q.traits)) } : {}),
    })),
  );
  return out.length ? out : null;
}

/** What `pool` has to meet a requirement on `attr`: `own`, its total of that attribute, or the higher total of a meet of `meets`. */
export function attributeMeeting(
  attr: number,
  own: number,
  meets: ReadonlyArray<GroupAttributeMeet>,
  pool: ReadonlyArray<number>,
  value: (k: number, a: number) => number,
): number {
  let best = own;
  for (const m of meets) {
    if (m.required !== attr) continue;
    let total = 0;
    for (const k of pool) if (!m.counts || m.counts[k]) total += value(k, m.by);
    if (total > best) best = total;
  }
  return best;
}
