import { CostChange } from '../../modifiers/model';
import { CostFacts, CostMission, CostModel } from '../model';
import { own, withRows } from '../rows';

// The helpers of the cost models of the cards whose cost counts the player's missions, or the dilemmas beneath them (#1696). Every mission
// on the table is the player's; an empty slot counts as nothing, and a headquarters is neither a planet
// nor a space mission.
// Each card's model is its cost ability, in its definition in `src/lib/cards/` (#2001).

type Test = (m: CostMission) => boolean;

const isPlanet: Test = (m) => m.type === 'p';
export const isSpace: Test = (m) => m.type === 's';
export const hasIcon =
  (icon: string): Test =>
  (m) =>
    m.icons.includes(icon);
export const inRegion =
  (region: string): Test =>
  (m) =>
    (m.regions ?? []).includes(region);

export const countOf = (facts: CostFacts, test: Test): number => (facts.missions ?? []).filter(test).length;
export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "Cost `step` for each <mission that passes `test`>": the reason names the count, `what(n)`. */
export const perMission =
  (step: number, test: Test, what: (n: number) => string): CostChange =>
  ({ play, facts }) => {
    const n = countOf(facts, test);
    return n > 0 ? { cost: play.printed + step * n, reason: what(n) } : null;
  };

/** The model of `title`, whose own cost `change` sets. */
export const ownModel = (title: string, label: string | undefined, change: CostChange): CostModel =>
  withRows({ title, ...(label ? { label } : {}), family: 'ownCost' }, own(change));

// "When you play this personnel, he (she) is cost +2 for each planet mission you command."
export const plusTwoPerPlanet = (title: string, label: string): CostModel =>
  ownModel(
    title,
    label,
    perMission(2, isPlanet, (n) => `you command ${plural(n, 'planet mission', 'planet missions')}`),
  );
