import type { PlacedAttemptBegins } from './model';
import { modelOf } from './registry';

/** A bot's dilemma in the player's core, as `attemptBeginsOf` reads it: its instance id and its card name. */
export interface CoreDilemma {
  id: string;
  name: string;
}

/** What the bot's dilemmas in the player's core do as an attempt begins (#3191). */
export interface AttemptBeginsResult {
  /** The sums the copies add to the bot's draw and its spend. */
  draw: number;
  spend: number;
  /** The ids of the copies removed from the game, in core order. */
  removed: string[];
  /** One change per title that acted, "Inferiority", with its sums, in the order of the first copy. */
  changes: { source: string; draw: number; spend: number }[];
}

/**
 * The `attempt.begins` hooks of the bot's dilemmas in the player's core (#3191, 1.b), from the base `draw` and `spend`
 * of the attempt and the size of the bot's dilemma pile: each copy's hook once, in core order, so each copy decides on
 * its own and reads the draw the copies before it raised. A name the registry lacks has no hook.
 */
export function attemptBeginsOf(core: ReadonlyArray<CoreDilemma>, draw: number, spend: number, pileSize: number): AttemptBeginsResult {
  const result: AttemptBeginsResult = { draw: 0, spend: 0, removed: [], changes: [] };
  for (const { id, name } of core) {
    const model = modelOf(name);
    const hook = model?.placed?.['attempt.begins'];
    if (!model || !hook) continue;
    const begins: PlacedAttemptBegins = {
      draw: draw + result.draw,
      spend: spend + result.spend,
      pileSize,
      change: (d, s) => {
        result.draw += d;
        result.spend += s;
        const change = result.changes.find((c) => c.source === model.title);
        if (change) {
          change.draw += d;
          change.spend += s;
        } else result.changes.push({ source: model.title, draw: d, spend: s });
      },
      removeFromGame: () => void result.removed.push(id),
    };
    hook(begins);
  }
  return result;
}
