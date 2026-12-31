// The game half of the instruction kind `takeNamedDilemmas` (#3239, #3167): its run, its prompt, its roll, and its record
// with the record's check and log text. Its data half is `src/lib/instructions/takeNamedDilemmas.ts`.
//
// Krim Thoughtful Tactician (#2026), in a bot game only: a dilemma named, each copy of it in the bot's dilemma pile beneath
// the player's completed mission, then the pile shuffled face down in the order the action carries; Ohhhh! Nothing
// Happened! (#2513) removes the first copy from the game, My Patience Has Limits (#2620) none, one or each. The prompt
// reads the titles it offers from `nameableDilemmaTitles` of `PromptContext`, since they come from the page's card data.

import type { TakeNamedDilemmasInstruction } from '../../../../../lib/effectSteps';
import type { ResolveStep } from '../../ResolvingPanel';
import { shuffledIds, tableReducer, type TableState } from '../../tableReducer';
import { completedMissionSlots, namedDilemmaCopies } from '../../orders';
import { cardsText } from '../../logWords';
import { removeFromGame } from '../removeFromGame';
import { isNames } from '../record/entries';
import { cardName } from '../record/entryFor';
import type { EffectStepInput } from '../state';
import type { EffectStepAction, InstructionRunner, PromptContext, StageRun } from './stage';

// Krim's take (#2026): the dilemma named, the copies taken from the bot's dilemma pile, and the completed mission
// they went beneath; no `mission` when there was no completed mission or no copy.
// `revealed` and `points` (#2620, My Patience Has Limits): the count of the copies revealed, and the points the
// removal of each copy lost; the record names only the removed copies.
export type TakeDilemmasRecord = {
  step: 'takeDilemmas';
  named: string;
  cards: string[];
  mission?: string;
  removed?: true;
  revealed?: number;
  points?: number;
};

function runTakeNamedDilemmasStage(step: TakeNamedDilemmasInstruction, input: EffectStepInput, stage: StageRun): StageRun | null {
  // It leads its stage.
  if (!stage.lead) return null;
  const { subject, start } = stage;
  // Krim Thoughtful Tactician (#2026): a dilemma title, each copy of it in the bot's dilemma pile
  // beneath a completed mission (the player's pick when more than one), then the pile shuffled face down in the
  // order the action carries. With no completed mission no copy moves, and the pile is still shuffled.
  if (typeof input.name !== 'string') return null;
  const named = input.name.trim();
  // Any title is a name, as for `nameCard`'s dilemma: one with no copy in the pile takes none.
  if (!named) return null;
  if (step.removeChosen) {
    // My Patience Has Limits (#2620): every copy revealed, then none, one or each removed from the game; each for
    // `losePoints` more points, lost once, refused with no points to lose.
    if (subject.kind !== 'order' || input.missionIndex !== undefined) return null;
    const choice = input.remove;
    if (choice !== 'none' && choice !== 'one' && choice !== 'each') return null;
    if (choice === 'each' && stage.table.score <= 0) return null;
    const copies = namedDilemmaCopies(stage.table, named);
    const leaving = choice === 'each' ? copies : choice === 'one' ? copies.slice(0, 1) : [];
    const removed = removeFromGame(
      stage.table,
      leaving.map((c) => c.id),
    );
    if (!removed) return null;
    const scored = choice === 'each' ? tableReducer(removed, { type: 'adjustScore', delta: -step.removeChosen.losePoints }) : removed;
    const points = scored.score - removed.score;
    return {
      ...stage,
      table: tableReducer(scored, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) }),
      record: {
        step: 'takeDilemmas',
        named,
        cards: leaving.map((c) => cardName(start, c.id)),
        removed: true,
        revealed: copies.length,
        ...(choice === 'each' ? { points } : {}),
      },
    };
  }
  if (step.removeOne) {
    // Ohhhh! Nothing Happened! (#2513): the first copy found leaves the pile, removed from the game, with no mission.
    if (subject.kind !== 'order' && subject.kind !== 'trigger') return null;
    if (input.missionIndex !== undefined) return null;
    const copy = namedDilemmaCopies(stage.table, named).slice(0, 1);
    const removed = removeFromGame(
      stage.table,
      copy.map((c) => c.id),
    );
    if (!removed) return null;
    return {
      ...stage,
      table: tableReducer(removed, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) }),
      record: { step: 'takeDilemmas', named, cards: copy.map((c) => cardName(start, c.id)), removed: true },
    };
  }
  if (subject.kind !== 'order') return null;
  const missions = completedMissionSlots(stage.table);
  const missionIndex = missions.length === 1 && input.missionIndex === undefined ? missions[0] : input.missionIndex;
  if (missions.length ? missionIndex === undefined || !missions.includes(missionIndex) : input.missionIndex !== undefined) return null;
  const copies = missionIndex === undefined ? [] : namedDilemmaCopies(stage.table, named);
  let table = copies.reduce<TableState>(
    (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: missionIndex!, pile: 'underMission' } }),
    stage.table,
  );
  table = tableReducer(table, { type: 'shuffle', location: 'dilemmaPile', ...(input.order ? { order: input.order } : {}) });
  return {
    ...stage,
    table,
    record: {
      step: 'takeDilemmas',
      named,
      cards: copies.map((c) => cardName(start, c.id)),
      ...(copies.length ? { mission: cardName(start, table.missions[missionIndex!].mission!.id) } : {}),
    },
  };
}

function takeNamedDilemmasPrompt(step: TakeNamedDilemmasInstruction, { table, send, nameableDilemmaTitles }: PromptContext): ResolveStep {
  // Krim Thoughtful Tactician (#2026): a dilemma of the bot's, and the completed mission its copies go beneath; with
  // `removeOne` (#2513), no mission: the first copy is removed from the game.
  // `removeChosen` (#2620): no mission; once named, the count of the copies revealed and the choice of the removal.
  return {
    step: 'takeDilemmas',
    titles: nameableDilemmaTitles(),
    ...(step.removeOne ? { removeOne: true as const } : {}),
    ...(step.removeChosen
      ? {
          removeChosen: {
            losePoints: step.removeChosen.losePoints,
            canLosePoints: table.score > 0,
            copiesOf: (name: string) => namedDilemmaCopies(table, name).length,
            onRemove: (name: string, remove: 'none' | 'one' | 'each') => send({ name, remove }),
          },
        }
      : {}),
    missions:
      step.removeOne || step.removeChosen
        ? []
        : completedMissionSlots(table).map((index) => ({ index, mission: table.missions[index].mission! })),
    onTake: (name, missionIndex) => send({ name, ...(missionIndex === undefined ? {} : { missionIndex }) }),
  };
}

// Krim's take of the named copies (#2026; with `removeOne`, the first copy, #2513) gets the order of the cards that
// stay in the dilemma pile. Undo, redo and a reload replay the order the action carries. Its order is the stage's: it
// ends the rolls (`rollEnds`), on the action the rolls before it gave.
function takeNamedDilemmasRoll(
  step: TakeNamedDilemmasInstruction,
  table: TableState,
  action: EffectStepAction,
): EffectStepAction | undefined {
  if (action.order) return undefined;
  const name = typeof action.name === 'string' ? action.name.trim() : '';
  const leaving = new Set(
    (step.removeChosen
      ? namedDilemmaCopies(table, name).slice(0, action.remove === 'each' ? undefined : action.remove === 'one' ? 1 : 0)
      : step.removeOne
        ? namedDilemmaCopies(table, name).slice(0, 1)
        : completedMissionSlots(table).length
          ? namedDilemmaCopies(table, name)
          : []
    ).map((c) => c.id),
  );
  return { ...action, order: shuffledIds(table.dilemmaPile.filter((c) => !leaving.has(c.id))) };
}

/** The game half of `takeNamedDilemmas`. */
export const takeNamedDilemmasRunner: InstructionRunner<TakeNamedDilemmasInstruction, TakeDilemmasRecord> = {
  recordName: () => 'takeDilemmas',
  // It waits for the player's name.
  leadsWithoutInput: () => false,
  run: runTakeNamedDilemmasStage,
  prompt: takeNamedDilemmasPrompt,
  roll: takeNamedDilemmasRoll,
  rollEnds: () => true,
  records: {
    takeDilemmas: {
      isValid: (s) =>
        typeof s.named === 'string' &&
        s.named !== '' &&
        isNames(s.cards) &&
        (s.removed === true
          ? s.mission === undefined &&
            (s.revealed === undefined
              ? s.cards.length <= 1 && s.points === undefined
              : typeof s.revealed === 'number' &&
                Number.isInteger(s.revealed) &&
                s.revealed >= s.cards.length &&
                (s.points === undefined || (typeof s.points === 'number' && Number.isInteger(s.points) && s.points <= 0)))
          : s.removed === undefined &&
            (s.mission === undefined ? s.cards.length === 0 : typeof s.mission === 'string' && s.mission !== '')),
      clauses: (s) => {
        // My Patience Has Limits (#2620): the count of the copies revealed, then the removed ones and the points lost.
        if (s.revealed !== undefined)
          return [
            `named ${s.named}`,
            `revealed ${s.revealed === 1 ? '1 copy' : `${s.revealed} copies`} in the bot's dilemma pile`,
            s.cards.length ? `removed ${cardsText(s.cards)} from the game` : 'removed no copy',
            ...(s.points !== undefined ? [`lost ${-s.points} ${s.points === -1 ? 'point' : 'points'}`] : []),
            "shuffled the bot's dilemma pile",
          ];
        return [
          `named ${s.named}`,
          s.cards.length
            ? s.removed
              ? `removed ${cardsText(s.cards)} from the game`
              : `placed ${cardsText(s.cards)} beneath ${s.mission}`
            : 'took no copy',
          "shuffled the bot's dilemma pile",
        ];
      },
    },
  },
};
