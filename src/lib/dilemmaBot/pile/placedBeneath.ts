import type { CoreDilemma } from './attemptBegins';
import type { PlacedBeneathDilemma } from './model';
import { modelOf } from './registry';

/** A dilemma a bot's dilemma in the player's core returns from beneath a mission (#3290), and the title of that copy. */
export interface PlacedBeneathReturn {
  id: string;
  by: string;
}

/**
 * The `cards.placed` hooks of the bot's dilemmas in the player's core (#3290, Unwinnable Duel), as a card effect places
 * `placed` beneath the mission `mission` outside any attempt: each copy's hook once, in core order, so each reads the
 * dilemmas beneath the mission and the titles of the dilemma pile as the copies before it left them. `beneath` is every
 * dilemma beneath that mission, the placed one too; the hook never sees the placed one as one to return. `pileTitles`
 * are the titles of the cards in the bot's dilemma pile, and `roll` a random number in [0, 1) for each random pick.
 */
export function placedBeneathReturnsOf(
  core: ReadonlyArray<CoreDilemma>,
  mission: string,
  placed: PlacedBeneathDilemma,
  beneath: ReadonlyArray<PlacedBeneathDilemma>,
  pileTitles: readonly string[],
  roll: () => number,
): PlacedBeneathReturn[] {
  const returns: PlacedBeneathReturn[] = [];
  const titles = [...pileTitles];
  for (const { name } of core) {
    const model = modelOf(name);
    const hook = model?.placed?.['cards.placed'];
    if (!model || !hook) continue;
    const others = beneath.filter((d) => d.id !== placed.id && !returns.some((r) => r.id === d.id));
    const id = hook({
      mission,
      placed,
      others,
      pileCopies: (title) => titles.filter((t) => t === title).length,
      pick: (pool) => pool[Math.min(pool.length - 1, Math.floor(roll() * pool.length))],
    });
    const returned = others.find((d) => d.id === id);
    if (!returned) continue;
    returns.push({ id: returned.id, by: model.title });
    titles.push(returned.title);
  }
  return returns;
}

/** Whether a bot's dilemma in the player's core has a `cards.placed` hook (#3290): the table rolls its picks only then. */
export const placedBeneathHooked = (core: ReadonlyArray<CoreDilemma>): boolean =>
  core.some(({ name }) => !!modelOf(name)?.placed?.['cards.placed']);
