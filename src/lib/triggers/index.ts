// The trigger registry (#1903, part 1 of #1867): every trigger row, by title, and the titles for the model
// backlog. A row is plain data (`model.ts`); the rows are in the card definitions (`src/lib/cards/`, #1999), and the
// files of `titles/` hold the helpers that build them.

import { cardTitleOf } from '../cardTitle';
import {
  abilitiesOpenedBy,
  abilityRowsOf,
  CARD_DEFINITIONS,
  indexOf,
  openerKindOf,
  TIMING_EVENTS,
  type Ability,
  type CardDefinition,
  type ResponseKind,
  type TimingEvent,
} from '../cards';
import type { ViewMission } from '../tableView';
import { returnsRevealedDilemma, STEP_OF_EVENT, type GameEvent, type GameEventKind, type TriggerRow } from './model';
import { RULE_TRIGGER_ROWS } from './rules';

export * from './model';
export { DAMAGE_RULE_ROW, PLACED_DILEMMA_ROWS, RULE_TRIGGER_ROWS } from './rules';
export { isTheNamedCard, namedHere, replacePickOf } from './events/dilemmaRevealed';

/** What kind of response a row is (#2006): the `response` and `mandatory` of its ability in its card's definition. */
export interface RowResponse {
  kind: ResponseKind;
  mandatory: boolean;
}

const responseOfAbility = (ability: Ability, row: TriggerRow): RowResponse => ({
  kind: ability.response ?? 'other',
  mandatory: ability.mandatory ?? !row.may,
});

/**
 * The stages of the response window (#2006), in the order it offers them: cost modifiers, prevents, then the other
 * responses, mandatory before optional (`responseWindowOf`). Within a cost modifier or a prevent stage, too, the
 * window offers the mandatory responses first.
 */
export const RESPONSE_STAGES = ['costModifier', 'prevent', 'mandatory', 'optional'] as const;
export type ResponseStage = (typeof RESPONSE_STAGES)[number];

/** The stage of the window a response is offered in. */
export const stageOfResponse = (r: RowResponse): ResponseStage => (r.kind !== 'other' ? r.kind : r.mandatory ? 'mandatory' : 'optional');

const STEP_RANK = new Map<TimingEvent, number>(TIMING_EVENTS.map((step, i) => [step, i]));

/**
 * The trigger rows of `definitions` in chip order (#2097). `pendingTriggersOf` offers the rows of one event in row
 * order, and the definitions come in the order of `DEFINITIONS_BY_SET` and of each set's index. So the rows are sorted by
 * the place of their event's step in `TIMING_EVENTS`, then by the stage of the response window their ability is
 * offered in (`RESPONSE_STAGES`, mandatory first), then by the ability's `rank`; the sort is stable, so the rest
 * stays in definition order. A card that must show its chip ahead of another sets a `rank` in its own definition.
 * `triggerDefinitions.test.ts` pins the titles of each kind.
 */
export function inChipOrder(definitions: readonly CardDefinition[] = CARD_DEFINITIONS): TriggerRow[] {
  const keyed = abilityRowsOf('trigger', definitions).map(({ row, ability }) => {
    const response = responseOfAbility(ability, row);
    return {
      row,
      key: [
        STEP_RANK.get(STEP_OF_EVENT[row.event.kind]) ?? TIMING_EVENTS.length,
        RESPONSE_STAGES.indexOf(stageOfResponse(response)),
        response.mandatory ? 0 : 1,
        ability.rank ?? Infinity,
      ],
    };
  });
  const byKey = (a: number[], b: number[]): number => a.reduce((d, x, i) => d || (x === b[i] ? 0 : x < b[i] ? -1 : 1), 0);
  return keyed.sort((a, b) => byKey(a.key, b.key)).map((k) => k.row);
}

/** Every trigger row, in chip order. */
export const TRIGGER_ROWS: readonly TriggerRow[] = inChipOrder();

// A card's rows stay in definition order, whatever the chip order: a log entry saves a row as its index among them.
// A rule's rows (#2188) are found by the rule's name, which no card has.
const BY_TITLE = new Map<string, TriggerRow[]>();
for (const r of [...indexOf('trigger'), ...RULE_TRIGGER_ROWS]) {
  const key = r.title.toLowerCase();
  BY_TITLE.set(key, [...(BY_TITLE.get(key) ?? []), r]);
}

// A rule's rows (#2188) come after the cards' rows, where `triggerRowsAtStep` puts them.
const BY_EVENT = new Map<GameEventKind, TriggerRow[]>();
for (const r of [...TRIGGER_ROWS, ...RULE_TRIGGER_ROWS]) BY_EVENT.set(r.event.kind, [...(BY_EVENT.get(r.event.kind) ?? []), r]);

/** The trigger rows of a card, by its name or title, in row order. */
export const triggerRowsOf = (name: string): readonly TriggerRow[] => BY_TITLE.get(cardTitleOf(name).toLowerCase()) ?? [];

/** The rows that wait for an event of `kind`, the rules' rows last. */
export const triggerRowsFor = (kind: GameEventKind): readonly TriggerRow[] => BY_EVENT.get(kind) ?? [];

const RANK = new Map(TRIGGER_ROWS.map((r, i) => [r, i]));
const AT_STEP = new Map<string, readonly TriggerRow[]>();

/**
 * The trigger rows that the step `step` opens (#2005), for an event of `kind`, in chip order: the abilities of the card
 * definitions opened `when` that step, and at the start or the end of the turn those opened by `turn` too
 * (`abilitiesOpenedBy`), then the rows of the rules of the table (#2188). A row that waits for another kind of event at
 * the same step is not one of them. At `dilemma.action` the trigger rows opened `while` a personnel faces a dilemma
 * (#2600, Are You Brain Dead?!'s "While your personnel is facing a dilemma, …") come too: "the word "while" (meaning
 * the interrupt can be played any time the indicated condition is true)" (Play and Draw Cards, p. 8), and the moments
 * of the facing are the only times a facing response may be used ("2. Execute Orders" › "Facing Dilemmas", p. 11).
 * Such a row has no once-per-dilemma limit (`openedWhile`).
 */
// An ability opened `while` a `Condition` of the table holds, with no span, or during the attempt of its own personnel
// (#2799).
const openedWhileCondition = (ability: Ability): boolean =>
  'while' in ability.opens &&
  ((typeof ability.opens.while === 'object' && ability.opens.during === undefined) ||
    (ability.opens.while === 'selfAttempting' && ability.opens.during === 'attemptingMission'));

export function triggerRowsAtStep(step: TimingEvent, kind: GameEventKind): readonly TriggerRow[] {
  const key = `${step} ${kind}`;
  const cached = AT_STEP.get(key);
  if (cached) return cached;
  const turn = step === 'turn.start' ? 'start' : step === 'turn.end' ? 'end' : undefined;
  const abilities = [
    ...abilitiesOpenedBy('when', step),
    ...(turn ? abilitiesOpenedBy('turn', turn) : []),
    ...(step === 'dilemma.action' ? abilitiesOpenedBy('while', 'facingDilemma') : []),
    // "When your personnel is in combat" (#2655), a span, offered at the moments of the combat in progress.
    ...(step === 'combat.inProgress' ? abilitiesOpenedBy('while', 'inCombat') : []),
    // A "While" of a table condition and no span (#2856, Neutral Sector's "While you command a Maneuver event, flip this
    // mission."): its row is checked at the step of its own event, the moment the condition can come to hold. So is a row of
    // a personnel's own attempt (#2799, Tugat's "While this personnel is attempting a mission, if you discard a ship from
    // hand"), whose `where` tests the attempt.
    ...(STEP_OF_EVENT[kind] === step ? abilitiesOpenedBy('while').filter(({ ability }) => openedWhileCondition(ability)) : []),
  ];
  const rows = abilities
    .flatMap(({ ability }) => (ability.model?.concern === 'trigger' && ability.model.row.event.kind === kind ? [ability.model.row] : []))
    .sort((a, b) => (RANK.get(a) ?? 0) - (RANK.get(b) ?? 0));
  rows.push(...RULE_TRIGGER_ROWS.filter((r) => r.event.kind === kind && STEP_OF_EVENT[kind] === step));
  AT_STEP.set(key, rows);
  return rows;
}

/** The rows an event opens: those of its step and its kind (`triggerRowsAtStep`). */
export const triggerRowsAt = (event: GameEvent): readonly TriggerRow[] =>
  triggerRowsAtStep(event.step ?? STEP_OF_EVENT[event.kind], event.kind);

const RESPONSE = new Map<TriggerRow, RowResponse>(
  abilityRowsOf('trigger').map(({ row, ability }) => [row, responseOfAbility(ability, row)]),
);

const OPENED_WHILE = new Set<TriggerRow>(
  abilityRowsOf('trigger').flatMap(({ row, ability }) => (openerKindOf(ability.opens) === 'while' ? [row] : [])),
);

/**
 * Whether `row` is opened by a "While" (#2600): an action usable any time its condition holds, not a response to a
 * trigger, so the rule's once-per-dilemma limit of the "When … facing a dilemma" responses is not its own (Glossary ›
 * actions › Response actions, p. 15).
 */
export const openedWhile = (row: TriggerRow): boolean => OPENED_WHILE.has(row);

/** The response kind of `row`; a row of no definition (an invented card of a test) is of no special type, mandatory without "may". */
export const responseOfRow = (row: TriggerRow): RowResponse => RESPONSE.get(row) ?? { kind: 'other', mandatory: !row.may };

/** The titles of the registry, in the case of the card data, each once. */
export const TRIGGER_TITLES: readonly string[] = [...new Set(TRIGGER_ROWS.map((r) => r.title))];

/**
 * The titles of the `botDeck` rows (#1906): the trigger cards the bot can use from the `Deck:` section of its pile,
 * in the case of the card data.
 */
export const BOT_TRIGGER_TITLES: readonly string[] = [...new Set(TRIGGER_ROWS.filter((r) => r.source === 'botDeck').map((r) => r.title))];

/** The `botDeck` rows of a card, by its name or title, in row order: a log entry saves a use by its index among them (#2113). */
export const botDeckRowsOf = (name: string): readonly TriggerRow[] => triggerRowsOf(name).filter((r) => r.source === 'botDeck');

/** The `botDeck` rows among `titles` that wait for an event of `kind`, in row order. */
export const botTriggerRowsFor = (titles: readonly string[], kind: GameEventKind): readonly TriggerRow[] => {
  const held = new Set(titles.map((t) => cardTitleOf(t).toLowerCase()));
  return triggerRowsFor(kind).filter((r) => r.source === 'botDeck' && held.has(r.title.toLowerCase()));
};

/**
 * The dilemma titles that return to the dilemma pile when revealed at `mission` (#1789): the `named` of each card
 * placed on its mission card that has a `missionCard` row returning the revealed named dilemma
 * (`returnsRevealedDilemma`), each once. The bot's search reads them (`PileTableInput.returnedHere`).
 */
export function returnedNamesAt(mission: ViewMission | undefined): string[] {
  const titles = new Set(
    triggerRowsFor('dilemmaRevealed')
      .filter((r) => r.source === 'missionCard' && returnsRevealedDilemma(r))
      .map((r) => r.title.toLowerCase()),
  );
  if (!titles.size) return [];
  return Array.from(new Set((mission?.placedOn ?? []).flatMap((c) => (titles.has(c.title.toLowerCase()) && c.named ? [c.named] : []))));
}
