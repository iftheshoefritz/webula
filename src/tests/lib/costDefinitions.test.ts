// Issue #2001: the cost models moved from the lists of `src/lib/costModels/titles/` into the card definitions of
// `src/lib/cards/`. The registry holds the models it held before: `costDefinitions.json` records them, each hook by
// its outputs on the cost fixture tables (by a hash of that shape, with its family and label in the clear, so the fixture
// stays small and a failure names the model), and the titles that the order-dependent readers ask in registry order. It
// was recorded on `main` before the move. To re-record it after a deliberate change of a cost model, run
// `COST_DEFINITIONS=record yarn test costDefinitions` and review the diff of the fixture: no test writes it otherwise.
import { createHash } from 'crypto';
import { readdirSync, writeFileSync } from 'fs';
import { join } from 'path';
import { costFactsOf } from '../../app/decks/practice/costFacts';
import { cardDefinitionOf } from '../../lib/cards';
import type { CostFacts, CostModel, CostPlay } from '../../lib/costModels/model';
import { COST_REGISTRY, COST_ROWS } from '../../lib/costModels/registry';
import { costPlayOf } from '../../lib/playCost';
import { costFixtureTables } from '../fixtures/costTables';
import recorded from '../fixtures/costDefinitions.json';

const TABLES = costFixtureTables().map(([, t]) => t.table);
const FACTS: CostFacts[] = TABLES.map((t) => costFactsOf(t));
// Each table's first six hand cards, as plays, with that table's facts.
const PLAYS: [CostPlay, CostFacts][] = TABLES.flatMap((t, i) =>
  t.hand.slice(0, 6).map((c): [CostPlay, CostFacts] => [costPlayOf(c.card, c.id), FACTS[i]]),
);

// A value as JSON, each object's keys sorted: \`defineCard\` stamps the title last, and the order of keys is no output.
const sorted = (x: unknown): unknown =>
  typeof x === 'function'
    ? '[function]'
    : x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, (x as Record<string, unknown>)[k]]),
        )
      : x;
const plain = (v: unknown): unknown => (v === undefined ? null : JSON.parse(JSON.stringify(v, (_k, x) => sorted(x))));
const attempt = (f: () => unknown): unknown => {
  try {
    return plain(f());
  } catch (e) {
    return { throws: String(e) };
  }
};

// Each hook of a model by its outputs on the arguments it takes.
const PLAY_HOOKS = ['playCost', 'discardPlayCost', 'costOfPlay', 'personnelCostOfPlay', 'usesForPlay'] as const;
const FACT_HOOKS = ['recall', 'limitGrant', 'firstTurnGrant', 'limitCap', 'turnChoices'] as const;

/** A model in its shape: its data as JSON, each hook by its outputs, and the play test of its pending discount. */
export function costShapeOf(m: CostModel): unknown {
  const shape: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(m).sort(([a], [b]) => a.localeCompare(b))) {
    if ((PLAY_HOOKS as readonly string[]).includes(k)) {
      const hook = v as (p: CostPlay, f: CostFacts) => unknown;
      shape[k] = PLAYS.map(([p, f]) => attempt(() => hook(p, f)));
    } else if ((FACT_HOOKS as readonly string[]).includes(k)) {
      const hook = v as (f: CostFacts) => unknown;
      shape[k] = FACTS.map((f) => attempt(() => hook(f)));
    } else if (k === 'missionCostOfPlay') {
      const hook = v as (p: CostPlay, f: CostFacts, slot: number) => unknown;
      shape[k] = PLAYS.flatMap(([p, f]) => [0, 1, 2].map((slot) => attempt(() => hook(p, f, slot))));
    } else if (k === 'pendingDiscount') {
      const d = v as NonNullable<CostModel['pendingDiscount']>;
      shape[k] = { label: d.label, amount: d.amount, applies: PLAYS.map(([p]) => attempt(() => d.applies(p))) };
    } else {
      shape[k] = plain(v);
    }
  }
  return shape;
}

// The readers that ask the models in registry order (#2001), and the models each can answer for: `coreCostsOf` (a
// core cost: the order of a charge's parts, and the choice it keeps), `costUsesOf` (the uses offered), and
// `limitGrantsOf`, `firstTurnGrantsOf`, `limitCapsOf` and `turnChoicesOf` (the log and the limit lists).
const ORDERED_BY: Record<string, (m: CostModel) => boolean> = {
  coreCostsOf: (m) => !!m.costOfPlay,
  costUsesOf: (m) => !!m.usesForPlay,
  limitGrantsOf: (m) => !!m.limitGrant,
  firstTurnGrantsOf: (m) => !!m.firstTurnGrant,
  limitCapsOf: (m) => !!m.limitCap,
  turnChoicesOf: (m) => !!m.turnChoices,
};

const models = () => [...COST_REGISTRY.values()];
const record = () => ({
  order: Object.fromEntries(
    Object.entries(ORDERED_BY).map(([reader, takes]) => [
      reader,
      models()
        .filter(takes)
        .map((m) => m.title),
    ]),
  ),
  models: Object.fromEntries(
    models().map((m) => [
      m.title,
      `${m.family} ${m.label ?? '-'} ${createHash('sha1')
        .update(JSON.stringify(costShapeOf(m)))
        .digest('hex')}`,
    ]),
  ),
});

if (process.env.COST_DEFINITIONS === 'record') {
  writeFileSync(join(process.cwd(), 'src/tests/fixtures/costDefinitions.json'), `${JSON.stringify(record(), null, 1)}\n`);
}

const old = recorded as { order: Record<string, string[]>; models: Record<string, string> };

describe('the cost registry holds the same models after their move into the card definitions (#2001)', () => {
  const now = record();

  it('the same titles', () => {
    expect(Object.keys(now.models).sort()).toEqual(Object.keys(old.models).sort());
  });

  it('each model, its hooks by their outputs on the cost fixture tables', () => {
    const changed = Object.keys(old.models).filter((t) => now.models[t] !== old.models[t]);
    expect(changed.map((t) => [t, now.models[t]])).toEqual(changed.map((t) => [t, old.models[t]]));
  });

  it('the order of the models each order-dependent reader asks', () => {
    expect(now.order).toEqual(old.order);
  });

  it('the fixtures reach every kind of hook', () => {
    expect(PLAYS.length).toBeGreaterThan(20);
    expect(FACTS.length).toBeGreaterThan(5);
  });
});

describe('the cost models are in the card definitions (#2001)', () => {
  it('every model of the registry is the cost ability of its card definition', () => {
    const missing = models().filter((m) => !cardDefinitionOf(m.title)?.abilities.some((a) => a.model?.concern === 'cost'));
    expect(missing.map((m) => m.title)).toEqual([]);
  });

  it('no module of `costModels/titles/` exports a list of models', () => {
    const dir = join(process.cwd(), 'src/lib/costModels/titles');
    const lists = readdirSync(dir).flatMap((f) => {
      const mod = require(join(dir, f)) as Record<string, unknown>;
      return Object.entries(mod)
        .filter(([, v]) => Array.isArray(v) && v.some((x) => x && typeof x === 'object' && 'family' in x && 'title' in x))
        .map(([k]) => `${f}: ${k}`);
    });
    expect(lists).toEqual([]);
  });

  it("every row has its model's title and label", () => {
    for (const m of models()) {
      for (const r of m.rows ?? []) expect([m.title, r.title, r.label]).toEqual([m.title, m.title, m.label ?? r.label]);
    }
    expect(COST_ROWS.every((r) => r.title !== '')).toBe(true);
  });
});
