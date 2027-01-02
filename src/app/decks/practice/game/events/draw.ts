// The game half of the draw family (#3296, batch 3 of #3184): its readers of the log. The data half, the shapes and the
// specs, is `src/lib/triggers/events/draw.ts`. A new fact on an event changes the shape there and the reader here. No
// trigger's cost reads a group of these kinds, so the module has no `costGroup`.

import type { GameEvent, GameEventOf } from '../../../../../lib/triggers/model';
import type { PlayEffectRecord, RecordEntry } from '../record/entries';
import type { GameEventModule } from './shared';

/**
 * The draws of an effect's records (#2355, `game/draw.ts`), in the order of the records: one `drew` for each record of the
 * verb draw that drew a card, as the manual Draw gives it: a `draw` record by its `count`, and the `drew` of a stage whose
 * draw came after its first step. A draw of no card (an empty draw deck, an up-to draw of 0), or skipped, gives none.
 */
export function drewEventsOf(effect: PlayEffectRecord | null | undefined): GameEvent[] {
  const steps = Array.isArray(effect?.steps) ? effect.steps : [];
  const drew = (count: unknown): GameEvent[] => (typeof count === 'number' && count > 0 ? [{ kind: 'drew', count }] : []);
  return steps.flatMap((s): GameEvent[] => (!s || 'skipped' in s ? [] : [...(s.step === 'draw' ? drew(s.count) : []), ...drew(s.drew)]));
}

// The draws of the entry itself: the manual Draw, the counter draw held before its card moves, and Draw 7.
function drawEventsOf(entry: RecordEntry): GameEvent[] {
  switch (entry.kind) {
    case 'draw':
      // A solo draw of the choice gives no event of its own (#2657): step 2.c holds once the whole draw is done
      // (`drawnDilemmasEventOf`, `game/events/attemptStart.ts`).
      if (entry.from === 'dilemmaPile') return [];
      // A held counter draw (#2439) has not drawn yet: its responses answer it first.
      if (entry.held === true) return [{ kind: 'aboutToDrawCard', count: 1 }];
      return entry.to === 'hand' ? [{ kind: 'drew', count: 1 }] : [];
    case 'openingHand':
      return [{ kind: 'drew', count: typeof entry.count === 'number' ? entry.count : 0, opening: true }];
    default:
      return [];
  }
}

export const drawModule: GameEventModule<GameEventOf<'drew' | 'aboutToDrawCard'>> = {
  fromEntry: (entry) => drawEventsOf(entry),
  fromRecord: (_table, effect) => drewEventsOf(effect),
};
