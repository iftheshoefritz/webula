// The trigger registry (#1903, part 1 of #1867): every trigger row, by title, and the titles for the model
// backlog. A row is plain data (`model.ts`); the rows are in the card definitions (`src/lib/cards/`, #1999), and the
// files of `titles/` hold the helpers that build them.

import { cardTitleOf } from '../cardTitle';
import { abilitiesOpenedBy, CARD_DEFINITIONS, indexOf, type ResponseKind, type TimingEvent } from '../cards';
import { STEP_OF_EVENT, type GameEvent, type GameEventKind, type TriggerRow } from './model';

export * from './model';
export { UNEXPECTED_DIFFICULTIES } from './titles/bot';
export { REPLACE_PICK_TITLE, SELECT_AGAIN_TITLE } from './titles/reveal';

// The order of the offer chips (#1999). `pendingTriggersOf` offers the rows of one event in row order, and the
// definitions come in the order of the set files, which is alphabetical and which other registries read too. So the
// rows are sorted by the rank of their event's kind, then by the title lists below, as the rows stood before they
// moved; a title not listed comes after them, in definition order. A card that adds a row to a listed kind adds its
// title to the list where its chip should show. `triggerDefinitions.test.ts` pins the titles of each kind.
const KIND_ORDER: readonly GameEventKind[] = ['missionCompleted', 'played', 'turnStarted', 'killed', 'dilemmaRevealed', 'dilemmasDrawn', 'turnEnding'];
const CHIP_ORDER: Partial<Record<GameEventKind, readonly string[]>> = {
  missionCompleted: [
    'Distant Exploration',
    'Mission Accomplished',
    'Hurried Departure',
    'Debate Over Dinner',
    'U.S.S. Enterprise-E Federation Envoy',
    'U.S.S. Enterprise-D Explorer',
  ],
  played: ['Enrique Muniz Dependable Troubleshooter', 'VIP Welcome'],
  turnStarted: ['Quintessence', 'Six of Ten Invalidation Drone'],
  killed: ['Li Nalas Legend of Bajor', 'Sonak Recommended Science Officer'],
  dilemmaRevealed: ["Let's Try That Again, Shall We?", 'Dessert Disaster'],
  turnEnding: ['Storil Courageous Captain', 'Worf Honorable Explorer', "Ikat'ika Honorable Warrior"],
  // A "this personnel" prevent before one of any personnel present (#2082); the response window puts a prevent first.
  aboutTo: ['Relam', 'Revised Chakotay Imposturous First Officer'],
};

const rankOf = (list: readonly string[], item: string): number => (list.includes(item) ? list.indexOf(item) : list.length);

/** `rows` in chip order: by the rank of the event's kind, then by its kind's title list; the sort is stable. */
export const inChipOrder = (rows: readonly TriggerRow[]): TriggerRow[] =>
  [...rows].sort(
    (a, b) =>
      rankOf(KIND_ORDER, a.event.kind) - rankOf(KIND_ORDER, b.event.kind) ||
      rankOf(CHIP_ORDER[a.event.kind] ?? [], a.title) - rankOf(CHIP_ORDER[b.event.kind] ?? [], b.title)
  );

/** Every trigger row, in chip order. */
export const TRIGGER_ROWS: readonly TriggerRow[] = inChipOrder(indexOf('trigger'));

const BY_TITLE = new Map<string, TriggerRow[]>();
for (const r of TRIGGER_ROWS) {
  const key = r.title.toLowerCase();
  BY_TITLE.set(key, [...(BY_TITLE.get(key) ?? []), r]);
}

const BY_EVENT = new Map<GameEventKind, TriggerRow[]>();
for (const r of TRIGGER_ROWS) BY_EVENT.set(r.event.kind, [...(BY_EVENT.get(r.event.kind) ?? []), r]);

/** The trigger rows of a card, by its name or title, in row order. */
export const triggerRowsOf = (name: string): readonly TriggerRow[] => BY_TITLE.get(cardTitleOf(name).toLowerCase()) ?? [];

/** The rows that wait for an event of `kind`. */
export const triggerRowsFor = (kind: GameEventKind): readonly TriggerRow[] => BY_EVENT.get(kind) ?? [];

const RANK = new Map(TRIGGER_ROWS.map((r, i) => [r, i]));
const AT_STEP = new Map<string, readonly TriggerRow[]>();

/**
 * The trigger rows that the step `step` opens (#2005), for an event of `kind`, in chip order: the abilities of the card
 * definitions opened `when` that step, and at the start or the end of the turn those opened by `turn` too
 * (`abilitiesOpenedBy`). A row that waits for another kind of event at the same step is not one of them.
 */
export function triggerRowsAtStep(step: TimingEvent, kind: GameEventKind): readonly TriggerRow[] {
  const key = `${step} ${kind}`;
  const cached = AT_STEP.get(key);
  if (cached) return cached;
  const turn = step === 'turn.start' ? 'start' : step === 'turn.end' ? 'end' : undefined;
  const abilities = [...abilitiesOpenedBy('when', step), ...(turn ? abilitiesOpenedBy('turn', turn) : [])];
  const rows = abilities
    .flatMap(({ ability }) => (ability.model?.concern === 'trigger' && ability.model.row.event.kind === kind ? [ability.model.row] : []))
    .sort((a, b) => (RANK.get(a) ?? 0) - (RANK.get(b) ?? 0));
  AT_STEP.set(key, rows);
  return rows;
}

/** The rows an event opens: those of its step and its kind (`triggerRowsAtStep`). */
export const triggerRowsAt = (event: GameEvent): readonly TriggerRow[] => triggerRowsAtStep(event.step ?? STEP_OF_EVENT[event.kind], event.kind);

/** What kind of response a row is (#2006): the `response` and `mandatory` of its ability in its card's definition. */
export interface RowResponse {
  kind: ResponseKind;
  mandatory: boolean;
}
const RESPONSE = new Map<TriggerRow, RowResponse>(
  CARD_DEFINITIONS.flatMap((d) =>
    d.abilities.flatMap((a) => (a.model?.concern === 'trigger' ? [[a.model.row, { kind: a.response ?? 'other', mandatory: a.mandatory ?? !a.model.row.may }] as const] : []))
  )
);

/** The response kind of `row`; a row of no definition (an invented card of a test) is of no special type, mandatory without "may". */
export const responseOfRow = (row: TriggerRow): RowResponse => RESPONSE.get(row) ?? { kind: 'other', mandatory: !row.may };

/** The titles of the registry, in the case of the card data, each once. */
export const TRIGGER_TITLES: readonly string[] = [...new Set(TRIGGER_ROWS.map((r) => r.title))];

/**
 * The titles of the `botDeck` rows (#1906): the trigger cards the bot can use from the `Deck:` section of its pile,
 * in the case of the card data.
 */
export const BOT_TRIGGER_TITLES: readonly string[] = [...new Set(TRIGGER_ROWS.filter((r) => r.source === 'botDeck').map((r) => r.title))];

/** The `botDeck` rows among `titles` that wait for an event of `kind`, in row order. */
export const botTriggerRowsFor = (titles: readonly string[], kind: GameEventKind): readonly TriggerRow[] => {
  const held = new Set(titles.map((t) => cardTitleOf(t).toLowerCase()));
  return triggerRowsFor(kind).filter((r) => r.source === 'botDeck' && held.has(r.title.toLowerCase()));
};
