// The table's side of a mission's spend of counters (#1754, #2098): the `spend` abilities of the mission registry
// (#1907), one primitive that a mission's definition opts into. `missionSpendOffersOf` (in `game/effectSteps.ts`, since it
// reads the log) gives the offers, and `gameReducer` checks each spend again and makes the one log entry
// (`missionSpend`). These helpers read the table only, and name no mission: the rules text of each row is in the
// comment beside its `defineCard` block.

import { cardDisplayName } from '../../../lib/cardCount';
import { rowCardTitleOf } from '../../../lib/cardTitle';
import { downloadTakes, type DownloadOf, type DownloadInstruction, type Instruction } from '../../../lib/effectSteps';
import type { MissionSpendModel } from '../../../lib/missionModels';
import { commands, missions } from '../../../lib/tableView';
import type { TableState } from './tableReducer';
import { tableViewOf } from './tableView';

/** The slots whose mission has the title `title`, in slot order. */
export const slotsTitled = (table: TableState, title: string): number[] => missions(tableViewOf(table), { title }).map((m) => m.index);

/** Whether a mission slot of the player's holds a mission titled `title`, any version: "you command {title}". */
export const commandsMissionTitled = (table: TableState, title: string): boolean =>
  commands({ of: 'missions', titled: title }, title).holds(tableViewOf(table));

/** A card a spend's choice may pick. */
export interface SpendCandidate {
  id: string;
  name: string;
}

/** A download of the draw deck by a test, the step of a spend that needs the player's choice. */
export type SpendChoiceInstruction = DownloadInstruction & { of: Extract<DownloadOf, { kind: 'test' }> };

/** The step of a spend that needs the player's choice, or undefined. */
export const spendChoiceStep = (steps: Instruction[]): SpendChoiceInstruction | undefined =>
  steps.find((s): s is SpendChoiceInstruction => s.kind === 'download' && s.of.kind === 'test');

/** The cards a download step may take: the first copy of each card title in the draw deck that passes its test. */
export function spendCandidatesOf(table: TableState, step: SpendChoiceInstruction): SpendCandidate[] {
  const seen = new Set<string>();
  return table.drawDeck.flatMap((c) => {
    if (!c.card || !downloadTakes(step.of, c.card)) return [];
    const title = rowCardTitleOf(c.card);
    if (seen.has(title)) return [];
    seen.add(title);
    return [{ id: c.id, name: cardDisplayName(c.card) }];
  });
}

const countersText = (n: number): string => `${n} ${n === 1 ? 'counter' : 'counters'}`;

// The words of a spend's steps: "draw 2 cards", "download Caithlin Dar, Korrd, or St. John Talbot".
const stepPhrases = (steps: Instruction[]): string[] =>
  steps.flatMap((s) => {
    if (s.kind === 'draw' && s.count.kind === 'fixed') return [`draw ${s.count.count} ${s.count.count === 1 ? 'card' : 'cards'}`];
    if (s.kind === 'download' && s.of.kind === 'test') return [`download ${s.of.testText}`];
    return [];
  });

/** The label of a spend's button: "spend 1 counter to draw 2 cards". */
export const spendLabelOf = (spend: Pick<MissionSpendModel, 'counters' | 'steps'>): string =>
  `spend ${countersText(spend.counters)} to ${stepPhrases(spend.steps).join(' and ') || 'use it'}`;

/** The short text of a spend's button: "Spend 1: draw 2", "Spend 3: download". */
export function spendShortOf(spend: Pick<MissionSpendModel, 'counters' | 'steps'>): string {
  const lead = spend.steps.find((s) => s.kind === 'draw' || s.kind === 'download');
  const what =
    lead?.kind === 'draw' && lead.count.kind === 'fixed' ? `draw ${lead.count.count}` : lead?.kind === 'download' ? 'download' : 'use';
  return `Spend ${spend.counters}: ${what}`;
}
