// The game half of the completion of a mission (#3298, batch 5 of #3184): its reader of the log. The data half, the
// shape, the spec and the filters, is `src/lib/triggers/events/missionCompleted.ts`. A new fact on an event changes the
// shape there and the reader here. No trigger's cost reads a group of this kind, so the module has no `costGroup`, and
// no effect record gives one, so it has no `fromRecord`. The personnel Ba'ku Planet's completion killed are a `killed`
// of the entry, not of this module.

import { missionAt } from '../../../../../lib/tableView';
import type { GameEvent, GameEventOf, SkillUse } from '../../../../../lib/triggers/model';
import type { RecordEntry } from '../record/entries';
import { involvedPersonnel } from '../../completionEffects';
import type { TableState } from '../../tableReducer';
import { tableViewOf } from '../../tableView';
import { nameOf, names, type GameEventModule } from './shared';

/** The cover an entry recorded (#2262): each use with an id and its skills; none from an entry from before. */
function usedSkillsOf(entry: Extract<RecordEntry, { kind: 'missionCompleted' }>): SkillUse[] {
  if (!Array.isArray(entry.usedSkills)) return [];
  return entry.usedSkills.flatMap((u) => (u && typeof u.id === 'string' ? [{ id: u.id, skills: names(u.skills) }] : []));
}

export function completedEvent(table: TableState, entry: Extract<RecordEntry, { kind: 'missionCompleted' }>): GameEvent | null {
  const { mission } = entry;
  const usedSkills = usedSkillsOf(entry);
  const missionIndex = table.missions.findIndex((s) => s.mission && nameOf(s.mission) === mission);
  if (missionIndex < 0) return null;
  const slot = missionAt(tableViewOf(table), missionIndex);
  return {
    kind: 'missionCompleted',
    missionIndex,
    quadrant: slot?.quadrant ?? '',
    type: slot?.type ?? '',
    requirements: slot?.requirements ?? '',
    involved: involvedPersonnel(table, missionIndex).map((c) => c.id),
    ...(usedSkills.length ? { usedSkills } : {}),
    ...(usedSkills.length && typeof entry.branch === 'number' ? { branch: entry.branch } : {}),
    ...(typeof entry.began === 'number' ? { began: entry.began } : {}),
    ...(Array.isArray(entry.stoppedDuring) ? { stoppedDuring: names(entry.stoppedDuring) } : {}),
  };
}

export const missionCompletedModule: GameEventModule<GameEventOf<'missionCompleted'>> = {
  fromEntry: (entry, table) => {
    if (entry.kind !== 'missionCompleted' || entry.completed !== true) return [];
    const event = completedEvent(table, entry);
    return event ? [event] : [];
  },
};
