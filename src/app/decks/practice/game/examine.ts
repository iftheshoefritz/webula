// The show helpers of the verbs examine and reveal (#2307) that more than one kind or module reads, on the show
// primitive (`game/show.ts`): the cards a reveal's removal takes "this way" (`removedThisWay`, `revealedThisWayOf`), and
// the dilemma an attempt ability's examine shows (`examinableBottomDilemmaOf`, `examinedByAbility`). The run, the prompt
// and the records of each verb are in its game half (#3225): `game/instructions/examine.ts` and
// `game/instructions/reveal.ts`.

import type { Instruction, RemoveFromGameInstruction, RevealInstruction } from '../../../../lib/effectSteps';
import type { AttemptExamineStep } from '../../../../lib/attemptAbilities';
import { printedCost } from '../../../../lib/playCost';
import { textRequiresSkill } from '../../../../lib/dilemmaBot/pile/requiresSkill';
import { withCopyBeneathPlanetMission } from '../orders';
import { facedDilemmaOf, type CardInstance, type TableState } from '../tableReducer';
import { shownCardsOf, showCards } from './show';

/**
 * The cards a `removeFromGame` of the cards revealed this way removes (#2308): those of `revealed` its filter keeps, a
 * copy beneath a planet mission (Joachim), or (#3090, Helen Noel) a printed cost of at least `costAtLeast` and no
 * required skill. The others stay where they were revealed: "after you reveal a card, it returns to the location it was
 * revealed from" (Glossary › reveal, p. 19).
 */
export const removedThisWay = (table: TableState, revealed: CardInstance[], step: RemoveFromGameInstruction): CardInstance[] => {
  const of = step.of;
  if (of.kind !== 'revealedThisWay') return [];
  if ('withCopyBeneath' in of) return withCopyBeneathPlanetMission(table, revealed);
  return revealed.filter((c) => printedCost(c.card) >= of.costAtLeast && !textRequiresSkill(c.card));
};

/**
 * What a stage's reveal shows and what its removal of the cards revealed this way takes, read before the stage runs
 * (#2308, Joachim): for the panel, and for the order of the dilemma pile's shuffle after them (`withShuffleOrders`).
 */
export function revealedThisWayOf(table: TableState, steps: readonly Instruction[]): { revealed: CardInstance[]; removed: CardInstance[] } {
  const reveal = steps.find((s): s is RevealInstruction => s.kind === 'reveal');
  const revealed = reveal ? shownCardsOf(table, reveal.of) : [];
  const removal = steps.find((s): s is RemoveFromGameInstruction => s.kind === 'removeFromGame' && s.of.kind === 'revealedThisWay');
  return { revealed, removed: removal ? removedThisWay(table, revealed, removal) : [] };
}

/**
 * The bottom card of the dilemma stack an examine of it may show while a dilemma is faced (#2618, Triquadric
 * Algorithms): a face-down card other than the faced one, else none.
 */
export function examinableBottomDilemmaOf(table: TableState): CardInstance | undefined {
  const faced = facedDilemmaOf(table);
  const bottom = table.dilemmaStack[table.dilemmaStack.length - 1];
  return faced && bottom && bottom.id !== faced.id && bottom.face === 'down' ? bottom : undefined;
}

/**
 * The card an attempt ability's examine shows: the top card of the dilemma stack (#2194), or its bottom card while a
 * dilemma is faced (#2618, `examinableBottomDilemmaOf`).
 */
export function examinedByAbility(table: TableState, step: AttemptExamineStep): CardInstance | undefined {
  if (step.of.kind !== 'dilemmaStack' || (!step.of.top && !step.of.bottom)) return undefined;
  const card = step.of.top ? table.dilemmaStack[0] : examinableBottomDilemmaOf(table);
  if (!card) return undefined;
  const ran = showCards(table, [card.id], 'player');
  return ran?.shown.ids.length ? card : undefined;
}
