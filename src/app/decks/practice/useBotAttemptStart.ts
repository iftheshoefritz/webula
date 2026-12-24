import { useRef, useState } from 'react';
import { drawnPileTitles, pileAttemptOf, pileStackCardIds } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { PileSearchResult, randomLegalPileStack } from '../../../lib/dilemmaBot/pile/search';
import { TableSearchRequest, answerSearch } from '../../../lib/dilemmaBot/searchRequest';
import { seededRandom } from '../../../lib/dilemmaBot/simulator';
import { useSearchWorker } from '../../../lib/dilemmaBot/useSearchWorker';
import { useLatest } from '../../../hooks/useLatest';
import { missionModelOfCard } from '../../../lib/missionModels';
import type { TriggerRow } from '../../../lib/triggers';
import { pileTableInputOf } from './attempt';
import { CardInstance, TableAction, TableState, drawFromDilemmaPile, shuffledDilemmaPile } from './tableReducer';

export type BotAttemptAction = Extract<TableAction, { type: 'botAttempt' }>;
// The bot's draw of a split Start (#2151).
export type BotDrawAction = Extract<TableAction, { type: 'botDrawDilemmas' }>;
export type BotStartFields = Pick<
  BotAttemptAction,
  'missionIndex' | 'shipId' | 'personnel' | 'subtract' | 'botDraw' | 'botSpend' | 'drawCards' | 'changes' | 'downloadId'
>;

// A new seed for each bot attempt, so two attempts at the same table need not choose alike.
export const newBotSeed = (): number => Math.floor(Math.random() * 2 ** 31);

/**
 * Whether the bot redraws its dilemmas on its draw (#1563): `row` is the `botDeck` row on `dilemmasDrawn` its pile
 * holds and the log leaves usable (`botRedrawUseOf`, #1906, #2113), or null, and the draw and the search answer
 * the row's `botPolicy`.
 */
export const botRedraws = (row: TriggerRow | null, drawnCount: number, result: PileSearchResult): boolean =>
  !!row?.botPolicy && drawnCount >= row.botPolicy.minDrawn && result.mode === row.botPolicy.mode;

/**
 * The label of the mission that lets the bot search its dilemma pile to choose its dilemmas (#2907), a `drawDilemmas`
 * row of `chooseFromPile` on a mission of the player's slots, when the player began the attempt with `personnel`: fewer
 * than the row's `fewerThan`. Undefined when none does. The bot always searches when it may.
 */
export function dilemmasChosenFromPileBy(table: TableState, personnel: number): string | undefined {
  for (const slot of table.missions) {
    const model = missionModelOfCard(slot.mission?.card);
    for (const a of model?.abilities ?? [])
      if (a.trigger === 'drawDilemmas' && a.draw.kind === 'chooseFromPile' && personnel < a.draw.fewerThan) return model!.label;
  }
  return undefined;
}

/**
 * The bot's choice from its whole pile (#2907): the cards of `stack` and, after them, the first other cards of `pile`,
 * `count` in all, and the rest of the pile shuffled face down.
 */
export function chosenFromPile(pile: CardInstance[], stack: string[], count: number): { drawn: CardInstance[]; pile: CardInstance[] } {
  const ids = new Set(pileStackCardIds(pile, stack).slice(0, count));
  for (const c of pile) {
    if (ids.size >= count) break;
    ids.add(c.id);
  }
  const drawn = [...ids].map((id) => pile.find((c) => c.id === id)!);
  return { drawn, pile: shuffledDilemmaPile(pile.filter((c) => !ids.has(c.id))) };
}

interface Pending {
  id: number;
  // The table the draw was worked out on: a reply for any other table is dropped (#1299).
  table: TableState;
  action: Omit<BotAttemptAction, 'stack' | 'random'> | Omit<BotDrawAction, 'stack' | 'random'>;
  drawn: CardInstance[];
  request: TableSearchRequest;
  // The row the bot may redraw with, as the page read it when the draw was made (#2113).
  redrawRow: TriggerRow | null;
  // The ids of the first draw once the bot redrew (#1563): the request is then the redraw's.
  redrawn?: string[];
  // The number of dilemmas the bot chooses from its whole pile (#2907): `drawn` is then the pile.
  choose?: number;
}

/**
 * Start in a bot game (#1299). `start` draws the bot's dilemmas from the table, without touching it,
 * and asks the beam search of the pile bot for the stack (#1508). While the search runs, `choosing` is true.
 * The reply becomes one `botAttempt` action, handed to `onAction`, only when it answers the request
 * still pending and the table has not changed since. `cancel` drops the request. With nothing drawn,
 * or a mission whose requirements the bot cannot read, `start` hands the action over at once.
 * When the first answer lets the bot redraw with `redrawRow` (`botRedraws`, #1563), it puts the
 * drawn dilemmas on the bottom of the pile, face up, draws as many again and asks a second time,
 * under the same pending state, and the action carries both draws. `cardText` is the setting "Apply
 * card text to attributes" (#1668), which the action stamps on the attempt (#1665). `redrawRow` is the
 * page's `botRedrawUseOf` of the game, read from the log (#2113). `completions` is the page's `gameCompletionsOf` of the
 * log (#2964), the missions completed this game, which the attempt holds only once it starts.
 *
 * `draw` is the second half of a split Start (#2151): the attempt in progress waited in step 2.a while a response
 * was offered (`botStartSplits`), and the bot now draws its `draw` and searches with its `spend`, as the responses
 * left them, into one `botDrawDilemmas` action.
 */
export function useBotAttemptStart(
  table: TableState,
  onAction: (action: BotAttemptAction | BotDrawAction) => void,
  cardText = false,
  redrawRow: TriggerRow | null = null,
  completions: number[] = [],
) {
  const [choosing, setChoosing] = useState(false);
  const pending = useRef<Pending | null>(null);
  const nextId = useRef(0);
  const tableRef = useLatest(table);
  const onActionRef = useLatest(onAction);

  const clear = () => {
    pending.current = null;
    setChoosing(false);
  };

  const finish = (p: Pending, stack: string[]) => {
    clear();
    if (tableRef.current !== p.table) return;
    const redrawn = p.redrawn ? { redrawn: p.redrawn } : {};
    if (p.choose !== undefined) {
      const { drawn, pile } = chosenFromPile(p.drawn, stack, p.choose);
      onActionRef.current({ ...p.action, pile, drawn: drawn.map((c) => c.id), stack: pileStackCardIds(drawn, stack), random: false });
      return;
    }
    onActionRef.current({ ...p.action, ...redrawn, stack: pileStackCardIds(p.drawn, stack), random: false });
  };

  // The answer to the pending request. On the main thread, after a worker failed, the redraw's request
  // is answered there too.
  const answer = (id: number, result: PileSearchResult, mainThread: boolean) => {
    const p = pending.current;
    if (!p || p.id !== id) return;
    if (p.redrawn || p.choose !== undefined || tableRef.current !== p.table || !botRedraws(p.redrawRow, p.drawn.length, result)) {
      finish(p, result.best.stack);
      return;
    }
    // The redraw (#1563): the drawn dilemmas go to the bottom of what the draw left, face
    // up, as the switch to `'face'` returns them, and the bot draws an equal number.
    const returned = [...p.action.pile, ...p.drawn.map((c) => ({ ...c, face: 'up' as const }))];
    const { drawn, pile } = drawFromDilemmaPile(returned, p.drawn.length);
    const titles = drawnPileTitles(drawn.map((c) => c.card));
    const attempt = { ...p.request.attempt, botPile: [...drawnPileTitles(pile.map((c) => c.card)), ...titles] };
    const request: TableSearchRequest = { ...p.request, id: ++nextId.current, attempt, drawn: titles, seed: p.request.seed + 1 };
    const next: Pending = {
      ...p,
      id: request.id,
      action: { ...p.action, pile, drawn: drawn.map((c) => c.id) },
      drawn,
      request,
      redrawn: p.drawn.map((c) => c.id),
    };
    pending.current = next;
    if (mainThread) answer(request.id, answerSearch(request).result, true);
    else post(request);
  };

  const post = useSearchWorker(
    (response) => {
      if (response.kind === 'table') answer(response.id, response.result, response.thread === 'main');
    },
    // A worker that fails answers on the main thread, so the popup never waits for ever.
    () => {
      const p = pending.current;
      if (p) answer(p.id, answerSearch(p.request).result, true);
    },
  );

  // The draw of `count` dilemmas and the search with `spend` at the mission `missionIndex`, handed over as `base` with
  // the draw and the stack. `chosenBy`, the label of the mission that lets the bot search its pile (#2907): the bot
  // chooses `count` dilemmas from the whole pile, then shuffles the rest; at random, a shuffle then the draw.
  const run = (
    base: Omit<BotAttemptAction, 'pile' | 'drawn' | 'stack' | 'random'> | Omit<BotDrawAction, 'pile' | 'drawn' | 'stack' | 'random'>,
    count: number,
    spend: number,
    missionIndex: number,
    shipId: string | undefined,
    seed: number,
    withText: boolean,
    chosenBy: string | undefined,
  ) => {
    if (pending.current) return;
    const built = pileAttemptOf(pileTableInputOf(table, missionIndex, shipId, withText, completions));
    const { random } = built;
    const searched = chosenBy !== undefined && !random && count > 0;
    const { drawn, pile } = searched
      ? { drawn: table.dilemmaPile, pile: [] }
      : drawFromDilemmaPile(chosenBy !== undefined ? shuffledDilemmaPile(table.dilemmaPile) : table.dilemmaPile, count);
    const action = { ...base, pile, drawn: drawn.map((c) => c.id), ...(chosenBy !== undefined ? { chosenBy } : {}) };
    const titles = drawnPileTitles(drawn.map((c) => c.card));
    // The bot's pile while the stack is faced (#1518): what the draw left, with the drawn dilemmas at the
    // bottom. The stack is not chosen yet, so the drawn dilemmas it will take count too. Vault of
    // Tomorrow takes from it, and Outmatched consumes from its top. A search reads the whole pile.
    // The spend the player set is N, the cost the bot may spend at each reveal (#1555).
    const attempt = { ...built.attempt, botPile: [...drawnPileTitles(pile.map((c) => c.card)), ...titles], spend };
    if (random) {
      const stack = titles.length ? randomLegalPileStack(attempt, titles, spend, seededRandom(seed)) : [];
      onActionRef.current({ ...action, stack: pileStackCardIds(drawn, stack), random: true });
      return;
    }
    if (!titles.length) {
      const chosen = searched ? chosenFromPile(drawn, [], count) : null;
      const drew = chosen ? { pile: chosen.pile, drawn: chosen.drawn.map((c) => c.id) } : {};
      onActionRef.current({ ...action, ...drew, stack: [], random: false });
      return;
    }
    const id = ++nextId.current;
    const choose = searched ? { choose: count } : {};
    const request: TableSearchRequest = { id, kind: 'table', attempt, drawn: titles, n: spend, seed, ...choose };
    pending.current = { id, table, action, drawn, request, redrawRow: searched ? null : redrawRow, ...choose };
    setChoosing(true);
    post(request);
  };

  // The setting "Apply card text to attributes" (#1668): the search reads the attributes on the table
  // with it on, and the action stamps it, so the attempt keeps it for the label and the Resolve (#1665).
  const start = (fields: BotStartFields, seed: number = newBotSeed()) =>
    run(
      { type: 'botAttempt', ...fields, ...(cardText ? { cardText: true as const } : {}) },
      fields.botDraw,
      fields.botSpend,
      fields.missionIndex,
      fields.shipId,
      seed,
      cardText,
      dilemmasChosenFromPileBy(table, fields.personnel),
    );

  // The attempt's own setting, which its start stamped.
  const draw = (seed: number = newBotSeed()) => {
    const attempt = table.attempt;
    if (!attempt || attempt.botSpend === undefined) return;
    const withText = attempt.cardText === true;
    run(
      { type: 'botDrawDilemmas', ...(withText ? { cardText: true as const } : {}) },
      attempt.draw,
      attempt.spend,
      attempt.missionIndex,
      attempt.shipId,
      seed,
      withText,
      dilemmasChosenFromPileBy(table, attempt.personnel),
    );
  };

  return { choosing, start, draw, cancel: clear };
}
