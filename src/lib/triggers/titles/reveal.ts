// The helpers of the trigger rows that change the kept roll of a revealed dilemma (#1905, part 3 of #1867): Let's
// Try That Again, Shall We? in the core and Dessert Disaster in the hand. They wait for `dilemmaRevealed` and are taken on the revealed
// card's own buttons (`dilemma-select-again`, `dilemma-replace-pick`), never as offer chips: `selectAgainEventOf` and
// `replacePickOptionsOf` in `tableReducer.ts` read these rows against the standing reveal, while the card is
// unresolved, so the buttons, the actions `selectAgain` and `replacePick` and their log entries stay as #1847 made them.
// The rows are in the card definitions (`src/lib/cards/60s.ts`, #1999); this file keeps their titles and helpers.

import type { GameEventOf, TriggerContext } from '../model';

export const SELECT_AGAIN_TITLE = "Let's Try That Again, Shall We?";
export const REPLACE_PICK_TITLE = 'Dessert Disaster';

export const rolled = (event: GameEventOf<'dilemmaRevealed'>): boolean => event.picks.some((p) => p.length > 0);

const iconsOf = (icons: readonly string[]): string => icons.join('').toLowerCase();
const hasStaffingIcon = (icons: readonly string[]): boolean => /\[(cmd|stf)\]/.test(iconsOf(icons));

/**
 * Dessert Disaster's condition, on the view: a picked personnel with no staffing icon, and an unstopped, unpicked
 * [Stf] personnel present with it (the same away team, or the same ship's crew).
 */
export function replaceable(event: GameEventOf<'dilemmaRevealed'>, { view }: TriggerContext): boolean {
  const picked = new Set(event.picks.flat());
  const all = view.missions.flatMap((m) => [...m.awayTeam, ...m.ships.flatMap((s) => s.crew)]).filter((p) => p.type === 'personnel');
  const from = all.filter((p) => picked.has(p.id) && !hasStaffingIcon(p.icons));
  return from.some((f) =>
    all.some((p) => !picked.has(p.id) && !p.stopped && p.missionIndex === f.missionIndex && p.shipId === f.shipId && iconsOf(p.icons).includes('[stf]'))
  );
}
