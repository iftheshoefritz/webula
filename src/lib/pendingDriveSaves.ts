// The deck builder's saves that wait for Google Drive (#2255, step 5 of #2211). Offline, Save keeps
// the deck here, in localStorage, and `useDriveSync` writes it to Drive once the browser is online
// with a Drive session. The owner's rules (#2255):
//
// - One entry per deck: by its Drive file id, or by its title when it has none.
// - An entry with an id is written by the sync, unless the Drive file changed since the deck was
//   loaded (its `modifiedTime`). That entry stays, marked `conflict`, and the next Save of the deck
//   asks whether to overwrite the Drive copy or to save under another title.
// - An entry with no id is never written by the sync: the next Save online opens Save As, so the
//   player chooses the folder.
//
// An entry leaves the list only when Drive answers OK.

export const PENDING_DRIVE_SAVES_KEY = 'pendingDriveSaves';

export interface PendingDriveSave {
  /** The Drive file the save updates; null for a deck that has no Drive file yet. */
  driveId: string | null;
  title: string;
  /** The deck's LackeyCCG text. */
  contents: string;
  /** When the save was made, in ms since the epoch. */
  savedAt: number;
  /** The Drive file's `modifiedTime` when the deck was loaded or last saved, when known. */
  driveModifiedTime?: string;
  /** The Drive file changed since then, so the sync did not write it. */
  conflict?: boolean;
}

export const pendingSaveKey = (save: { driveId: string | null; title: string }): string =>
  save.driveId ? `id:${save.driveId}` : `title:${save.title}`;

const isPendingDriveSave = (value: unknown): value is PendingDriveSave => {
  const save = value as PendingDriveSave;
  return (
    typeof save === 'object' &&
    save !== null &&
    (save.driveId === null || typeof save.driveId === 'string') &&
    typeof save.title === 'string' &&
    typeof save.contents === 'string' &&
    typeof save.savedAt === 'number'
  );
};

/** The stored entries, read directly, so an async sync sees the latest list. */
export function readPendingSaves(): PendingDriveSave[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(PENDING_DRIVE_SAVES_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isPendingDriveSave) : [];
  } catch {
    return [];
  }
}

/** The list with `save` in place of the entry of the same deck, or added at the end. */
export function withPendingSave(saves: PendingDriveSave[], save: PendingDriveSave): PendingDriveSave[] {
  const key = pendingSaveKey(save);
  const index = saves.findIndex((s) => pendingSaveKey(s) === key);
  if (index === -1) return [...saves, save];
  return saves.map((s, i) => (i === index ? save : s));
}

/** The list without the entries of the given keys. */
export function withoutPendingSaves(saves: PendingDriveSave[], keys: string[]): PendingDriveSave[] {
  return saves.filter((s) => !keys.includes(pendingSaveKey(s)));
}

/** The list with the entry of `key` marked as a conflict. */
export function withPendingConflict(saves: PendingDriveSave[], key: string): PendingDriveSave[] {
  return saves.map((s) => (pendingSaveKey(s) === key ? { ...s, conflict: true } : s));
}
