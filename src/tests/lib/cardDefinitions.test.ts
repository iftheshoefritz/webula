import { readFileSync } from 'fs';
import { join } from 'path';
import { costFactsOf } from '../../app/decks/practice/costFacts';
import { tableViewOf } from '../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, windowOf } from '../../lib/attemptAbilities';
import {
  abilitiesOpenedBy,
  CARD_DEFINITIONS,
  cardDefinitionOf,
  checkedDefinitions,
  defineCard,
  DEFINITIONS_BY_SET,
  indexOf,
  openerKindOf,
  type Ability,
  type CardDefinition,
  type Concern,
} from '../../lib/cards';
import { cardTitleOf } from '../../lib/cardTitle';
import type { CostModel } from '../../lib/costModels/model';
import { COST_REGISTRY, costModelOf, costRegistryOf } from '../../lib/costModels/registry';
import { MISSION_MODELS } from '../../lib/missionModels';
import { MODIFIER_ROWS, modifierRowsOf, row, type ModifierRow } from '../../lib/modifiers';
import { mustCommandPersonnel } from '../../lib/modifiers/builders';
import { bottomFromHand } from '../../lib/effectSteps';
import { ORDER_MODELS, orderModelsOf, type OrderModel } from '../../lib/orderModels';
import { costPlayOf } from '../../lib/playCost';
import { PLACE_MODELS } from '../../lib/playPlaces';
import { PLAY_MODELS } from '../../lib/playModels';
import { CARD_REQUIREMENT_ROWS } from '../../lib/requirementRules';
import { DECK_RULE_ROWS } from '../../lib/deckRules';
import { RESOLVE_MODELS } from '../../lib/resolveModels';
import { STATE_EFFECT_ROWS } from '../../lib/stateEffects';
import { CARD_SPEND_ROWS } from '../../lib/cardSpends';
import { TRIGGER_ROWS } from '../../lib/triggers';
import { clauseUseLimit } from '../../lib/useLimit';
import { costFixtureTables } from '../fixtures/costTables';
import { expectSameRegistry, handWritten } from '../fixtures/registryEquality';

// Issue #1997: the card definitions, their derived indexes, and the equality of the registries before and after
// Starship Defiant Ripe for the Taking moved into one `defineCard` block.

const DEFIANT = 'Starship Defiant Ripe for the Taking';

// The card data's rows: name, set and game text, in file order.
const TSV_ROWS = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '').replace(/""/g, '"')));
  const col = (h: string) => head.indexOf(h);
  return rows.map((r) => ({
    name: r[col('Name')],
    set: r[col('Set')],
    type: r[col('Type')],
    mission: r[col('Mission')],
    gametext: r[col('gametext')] ?? '',
    keywords: r[col('Keywords')] ?? '',
  }));
})();
const firstRowOf = (title: string) => TSV_ROWS.find((r) => cardTitleOf(r.name).toLowerCase() === title.toLowerCase());

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

// The fixture tables of the cost tests, a few of them, for the functions of the rows.
const TABLES = costFixtureTables()
  .filter(([name]) => /^(costs|playable|unique) /.test(name))
  .map(([, t]) => t.table);
const VIEW_ARGS = TABLES.map((t) => [tableViewOf(t)]);
const COST_ARGS = TABLES.flatMap((t) => {
  const facts = costFactsOf(t);
  return t.hand.slice(0, 4).map((c) => [costPlayOf(c.card, c.id), facts]);
});

describe('the registries hold the same rows after the Defiant moved (#1997)', () => {
  it('the modifier rows: its permission, written the old way', () => {
    const old: ModifierRow = row(DEFIANT, 'played', 'play', { play: 'forbid' }, { condition: mustCommandPersonnel(4, '[AU][SF]') });
    // Every modifier row is in the definitions since #2000 (`modifierDefinitions.test.ts`): the others stand as they are.
    expectSameRegistry([...MODIFIER_ROWS.filter((r) => r.title !== DEFIANT), old], MODIFIER_ROWS, {
      args: VIEW_ARGS,
      orderFree: 'the permission is read on the play of its own card alone (`forbiddenBy`)',
    });
  });

  it('the cost registry: its may cost, written the old way', () => {
    const old: CostModel = {
      title: DEFIANT,
      family: 'ownCost',
      playCost: (play) => ({
        cost: play.printed,
        reason: 'you may play it at cost +3',
        choice: { label: 'Destroy an event: +3', cost: play.printed + 3 },
      }),
    };
    // The registry's models carry the hooks of their rows already; the old model had no rows, so it needs none.
    const live = [...COST_REGISTRY.values()];
    // Only the Defiant's model is taken out: every other cost model has moved in since (#2001).
    const before = [
      ...handWritten(
        live,
        indexOf('cost').filter((r) => r.title === DEFIANT),
      ),
      ...costRegistryOf([old]).values(),
    ];
    expectSameRegistry(before, live, {
      args: COST_ARGS,
      orderFree:
        'it has only a cost of its own play, which `costModelOf` reads by title; no core cost or use, the readers asked in registry order',
    });
  });

  it('the order models: its order, written the old way', () => {
    const old: OrderModel = {
      title: DEFIANT,
      index: 0,
      text: 'Place a card from hand on the bottom of your deck.',
      cost: [],
      steps: [bottomFromHand(1)],
    };
    // Only the Defiant's row is taken out: other cards' orders have moved in since (#2015).
    const derived = indexOf('order').filter((r) => r.title === DEFIANT);
    expectSameRegistry([...handWritten(ORDER_MODELS, derived), old], ORDER_MODELS, {
      orderFree: '`orderModelsOf` reads by title, and the Defiant has one order',
    });
  });

  it('the readers see the three rows', () => {
    expect(modifierRowsOf(DEFIANT.toLowerCase()).map((r) => [r.source, r.changes])).toEqual([['played', { play: 'forbid' }]]);
    expect(costModelOf(DEFIANT)?.playCost?.({ type: 'ship', printed: 4 }, COST_ARGS[0][1] as never)?.choice).toEqual({
      label: 'Destroy an event: +3',
      cost: 7,
    });
    expect(orderModelsOf(DEFIANT).map((m) => [m.index, m.cost])).toEqual([[0, []]]);
  });

  it('the harness fails on a changed row, and on a function with other outputs', () => {
    expect([VIEW_ARGS.length > 0, COST_ARGS.length > 0]).toEqual([true, true]);
    const changed = { ...ORDER_MODELS[0], text: 'Something else.' };
    expect(() => expectSameRegistry(ORDER_MODELS, [changed, ...ORDER_MODELS.slice(1)])).toThrow();
    const cost = (delta: number): CostModel => ({
      title: DEFIANT,
      family: 'ownCost',
      playCost: (play) => ({ cost: play.printed + delta, reason: '' }),
    });
    expect(() => expectSameRegistry([cost(3)], [cost(2)], { args: COST_ARGS })).toThrow();
  });
});

describe('the derived indexes (#1997)', () => {
  const LIVE: Record<Concern, readonly { title: string }[]> = {
    cost: [...COST_REGISTRY.values()],
    play: PLAY_MODELS,
    resolve: RESOLVE_MODELS,
    order: ORDER_MODELS,
    trigger: TRIGGER_ROWS,
    modifier: MODIFIER_ROWS,
    mission: MISSION_MODELS,
    attemptAbility: ATTEMPT_ABILITIES,
    place: PLACE_MODELS,
    requirement: CARD_REQUIREMENT_ROWS,
    deck: DECK_RULE_ROWS,
    stateEffect: STATE_EFFECT_ROWS,
    spend: CARD_SPEND_ROWS,
  };

  // An import cycle would leave an index empty while the registry loads: each definition's rows reach the registry.
  it.each(Object.keys(LIVE) as Concern[])('every row of the %s index is in its registry', (concern) => {
    const defined = CARD_DEFINITIONS.some((d) => d.abilities.some((a) => a.model?.concern === concern));
    const derived = indexOf(concern);
    expect(derived.length > 0).toBe(defined);
    const titles = new Set(LIVE[concern].map((r) => r.title));
    for (const r of derived) expect(titles).toContain(r.title);
  });

  it('lists the rows in definition order, and groups the abilities of a mission', () => {
    const missionAbility = { trigger: 'attributes', text: 'An invented ability.' } as const;
    const defs = [
      defineCard('Invented Mission', [
        {
          clause: 'One.',
          is: 'continuous',
          opens: { always: true },
          model: { concern: 'mission', label: 'Invented', row: missionAbility },
        },
        {
          clause: 'Two.',
          is: 'continuous',
          opens: { always: true },
          model: { concern: 'mission', label: 'Invented', row: { ...missionAbility, text: 'Two.' } },
        },
      ]),
      defineCard('Invented Ship', [
        {
          clause: 'Order - A.',
          is: 'action',
          opens: { order: true },
          model: { concern: 'order', row: { text: 'A.', cost: [], steps: [] } },
        },
        {
          clause: 'Order - B.',
          is: 'action',
          opens: { order: true },
          model: { concern: 'order', row: { text: 'B.', cost: [], steps: [] } },
        },
      ]),
    ];
    expect(indexOf('order', defs).map((m) => [m.title, m.index, m.text])).toEqual([
      ['Invented Ship', 0, 'A.'],
      ['Invented Ship', 1, 'B.'],
    ]);
    expect(indexOf('mission', defs)).toEqual([
      { title: 'Invented Mission', label: 'Invented', abilities: [missionAbility, { ...missionAbility, text: 'Two.' }] },
    ]);
    expect(abilitiesOpenedBy('order', undefined, defs).map((a) => [a.title, a.ability.clause])).toEqual([
      ['Invented Ship', 'Order - A.'],
      ['Invented Ship', 'Order - B.'],
    ]);
  });

  it('finds the abilities of an opener and its timing event', () => {
    expect(abilitiesOpenedBy('when', 'play.costRelated').map((a) => a.title)).toContain(DEFIANT);
    expect(abilitiesOpenedBy('when', 'mission.completed').map((a) => a.title)).not.toContain(DEFIANT);
  });

  it('throws on two definitions of one title', () => {
    const invented = (title: string): CardDefinition => defineCard(title, []);
    expect(() => checkedDefinitions([invented('Invented Card Subtitle'), invented('invented card subtitle')])).toThrow(
      'two card definitions',
    );
  });

  it('cardDefinitionOf finds a card by its name, in any case', () => {
    expect(cardDefinitionOf(DEFIANT)?.abilities).toHaveLength(3);
    expect(cardDefinitionOf(DEFIANT.toUpperCase())?.title).toBe(DEFIANT);
    expect(cardDefinitionOf('No Such Card')).toBeUndefined();
  });
});

// The tags of every ability agree with its clause and its row (#1997). Nothing reads them yet.
describe('the tags of the card definitions (#1997)', () => {
  const CONTINUOUS: Concern[] = ['modifier', 'place', 'requirement', 'deck', 'cost', 'mission', 'stateEffect'];
  const ACTIONS: Concern[] = ['play', 'resolve', 'order', 'trigger', 'attemptAbility', 'mission', 'cost', 'spend'];
  const CONTINUOUS_MISSION = ['requirements', 'standingCost', 'attributes', 'noComplete'];
  const DURING = { attempting: 'attemptingMission', facingDilemma: 'facingDilemma' } as const;

  const abilities: [string, Ability, number][] = CARD_DEFINITIONS.flatMap((d) =>
    d.abilities.map((a, i): [string, Ability, number] => [d.title, a, i]),
  );

  it.each(abilities)('%s: ability %#', (title, a, i) => {
    const kind = openerKindOf(a.opens);
    const clause = a.clause;
    // "When your personnel is attempting a mission" (#2401) is a span, not an instant: "(When/While) . . . is attempting a
    // mission" triggers process and may be used at any time until the end of step 4.a, and until the end of the mission
    // attempt (Glossary › attempting missions, 3.h and 5.a, p. 16).
    if (/^When [^.,]* is attempting a /.test(clause) && a.model?.concern === 'attemptAbility')
      expect(a.opens).toMatchObject({ while: 'personnelAttempting' });
    // A personnel's own gain "When this personnel is attempting a mission, if …" (#2964) is a continuous change for the span.
    else if (/^When this personnel is attempting a /.test(clause) && a.model?.concern === 'modifier') expect(kind).toBe('while');
    // So is "When your personnel is in combat" (#2655), from the combat's begin until its result.
    else if (/^When [^.,]* is in combat,/.test(clause)) expect(a.opens).toEqual({ while: 'personnelInCombat', during: 'inCombat' });
    // So is "When you have ten or more cards in your discard pile, this personnel cannot be killed or stopped" (#2920): a
    // state of the table that a protection stands on, not an event.
    else if (/^When you have [^.,]*, this personnel cannot be /.test(clause)) expect(kind).toBe('while');
    else if (/^When\b/.test(clause)) expect(kind).toBe('when');
    // "While this personnel is facing a dilemma …, you may … prevent and overcome that dilemma" (#2978, Donatra Honorable
    // Commander): a prevent of the whole dilemma has an effect only at its reveal, before its first action, so the row
    // is a response to the reveal.
    if (/^While this personnel is facing a dilemma [^.]*to prevent and overcome that dilemma\.$/.test(clause))
      expect(a.opens).toEqual({ when: 'dilemma.revealed' });
    // So is "each dilemma he faces … is prevented and overcome" (#2827, Montgomery Scott Relic).
    else if (/^While [^.]*, each dilemma he faces [^.]* is prevented and overcome\.$/.test(clause))
      expect(a.opens).toEqual({ when: 'dilemma.revealed' });
    else if (/^While\b/.test(clause)) expect(kind).toBe('while');
    // Roger Korby's text has no dash after "Order" (#2024): "Order  Name a unique personnel …".
    if (/^Order\b/.test(clause)) expect(kind).toBe('order');
    const turn = /^At the (start|end) of each of your turns/.exec(clause);
    if (turn) expect(a.opens).toEqual({ turn: turn[1] });
    if (kind !== 'when') expect([a.response, a.mandatory]).toEqual([undefined, undefined]);

    // A `botDeck` row's once-a-game limit (#2113) stands for the event the bot destroys to use it: its clause states none.
    const botDeckOnce = a.model?.concern === 'trigger' && a.model.row.source === 'botDeck' && a.limit?.per === 'game';
    expect(a.limit ?? null).toEqual(botDeckOnce ? a.limit : clauseUseLimit(clause));
    const tsv = firstRowOf(title);
    expect(tsv).toBeDefined();
    // A headquarters' play rule that the card data leaves out is quoted from the printed card (#2106), and no other
    // clause is, but the reminder text of the keyword Ritual (#3111).
    if (a.printed && a.model?.concern === 'play') {
      expect(tsv!.type).toBe('Event');
      expect(squash(tsv!.keywords)).toMatch(/\bRitual\./);
      expect(clause).toBe('When you play this event, if you do not command a Ritual, draw a card.');
    } else if (a.printed) {
      expect([tsv!.type, tsv!.mission]).toEqual(['Mission', 'H']);
      expect(clause).toMatch(/^You may play [^.]+ at this mission\.$/);
      expect(a.model?.concern === 'place' && !!a.model.row.headquarters).toBe(true);
      expect(squash(tsv!.gametext)).not.toContain(squash(clause));
    } else expect(squash(tsv!.gametext)).toContain(squash(clause));

    const m = a.model;
    // An order the table does not model (#1998) has no row: it only keeps its place among the card's orders.
    if (!m) {
      expect([a.is, a.opens]).toEqual(['action', { order: true }]);
      return;
    }
    expect(a.is === 'continuous' ? CONTINUOUS : ACTIONS).toContain(m.concern);
    if (m.concern === 'cost') expect(kind).toBe(a.is === 'action' ? 'when' : kind === 'always' ? 'always' : 'while');
    // "… cannot be prevented" (#2862) is continuous too, though its row stands on the reveal.
    const noPrevent = m.concern === 'mission' && m.row.trigger === 'onDilemmaReveal' && m.row.reveal.kind === 'noPrevent';
    if (m.concern === 'mission') expect(CONTINUOUS_MISSION.includes(m.row.trigger) || noPrevent).toBe(a.is === 'continuous');
    if (m.concern === 'modifier' && m.row.source === 'played') expect(a.opens).toEqual({ while: 'played' });
    // A state effect (#3099) opens on the condition it runs on.
    if (m.concern === 'stateEffect') expect(a.opens).toEqual({ while: m.row.condition });
    // A "When … is facing a dilemma" interrupt of the hand (#2398) opens at `dilemma.action`, an optional response.
    if (m.concern === 'attemptAbility' && kind === 'when') {
      expect([a.opens, a.response, a.mandatory, windowOf(m.row)]).toEqual([
        { when: 'dilemma.action' },
        'other',
        undefined,
        'facingDilemma',
      ]);
    } else if (m.concern === 'attemptAbility') expect(a.opens).toMatchObject({ while: expect.anything(), during: DURING[windowOf(m.row)] });
    // Torture (#2605) writes its limit of every copy in a sentence before "Order", and the order carries that limit.
    const orderClause = squash(clause).replace(/^You may play only one copy of this interrupt each turn\. (?=Order )/, '');
    if (m.concern === 'order') expect(orderClause.replace(/^Order( -)? /, '')).toBe(squash(m.row.text));

    const def = cardDefinitionOf(title)!;
    if (m.concern === 'order' || m.concern === 'attemptAbility') {
      const place = def.abilities
        .slice(0, i)
        .filter((o) => (m.concern === 'order' ? 'order' in o.opens : o.model?.concern === m.concern)).length;
      expect(m.row.index).toBe(place);
    }
    if (m.concern !== 'mission') expect(m.row.title).toBe(title);
  });

  it('each headquarters mission of the card data has exactly one play rule (#2106)', () => {
    const headquarters = [...new Set(TSV_ROWS.filter((r) => r.type === 'Mission' && r.mission === 'H').map((r) => cardTitleOf(r.name)))];
    expect(headquarters.length).toBeGreaterThan(20);
    const rules = indexOf('place').filter((m) => m.headquarters);
    expect(rules.map((m) => m.title).sort()).toEqual(headquarters.sort());
    for (const m of rules) expect([m.title, firstRowOf(m.title)?.mission]).toEqual([m.title, 'H']);
  });

  it('each definition is in the set folder of its first row in the card data', () => {
    for (const [set, defs] of Object.entries(DEFINITIONS_BY_SET))
      for (const d of defs) expect([d.title, firstRowOf(d.title)?.set]).toEqual([d.title, set]);
  });
});
