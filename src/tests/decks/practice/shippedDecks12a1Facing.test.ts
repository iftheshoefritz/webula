// Issue #2976 (12a-1 of #2816, part of #2771): five cards of the shipped decks used while a dilemma is faced. Khod and
// Kras exclude themselves from the random selections of a space or a planet dilemma (Shrouded in Light's seam,
// `excludeChosen`); William Telfer, Surmak Ren and Orb of the Emissary are "While … facing a dilemma" rows of the table
// that download a card. The five are real, on the table of `?fixture=bot-resolve-becalmed`, which faces Becalmed, a dual
// dilemma, at Bilana System's crew; the Bajoran Resistance personnel and the cards of the draw deck are invented.
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const KHOD = 'Khod Conniving Captain';
const KRAS = 'Kras Merciless Officer';
const TELFER = 'William Telfer Misguided Hypochondriac';
const SURMAK = 'Surmak Ren Resistance Doctor';
const ORB = 'Orb of the Emissary';

const CLAUSES: Record<string, string> = {
  [KHOD]: 'While this personnel is facing a space dilemma, you may exclude him from any random selections.',
  [KRAS]: 'While this personnel is facing a planet dilemma, you may exclude him from any random selections.',
  [TELFER]:
    'While this personnel is facing a dilemma, you may lose 5 points to download an interrupt. You may do this only once each turn.',
  [SURMAK]:
    'While this personnel is facing a dilemma, if he is present with two Bajoran Resistance personnel, you may lose 5 points to download an interrupt. You may do this only once each turn.',
  [ORB]: 'While your personnel present is facing a dilemma, you may download a Prophet card. You may do this only once each turn.',
};

const rowOf = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no card ${name}`);
  return row;
};
const nameOf = (c?: CardInstance) => c?.card?.originalName;
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

const invented = (id: string, type: string, originalName: string, keywords = ''): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    type,
    name: originalName.toLowerCase(),
    originalName,
    keywords,
    affiliation: type === 'personnel' ? 'Bajoran' : '',
    species: type === 'personnel' ? 'Bajoran' : '',
    cost: '2',
  } as CardInstance['card'],
  face: 'up',
});
const resistance = (id: string) => invented(id, 'personnel', `Invented Fighter ${id}`, 'Bajoran Resistance.');
const DRAW_DECK = [
  invented('dk-event', 'event', 'Invented Event'),
  invented('dk-interrupt', 'interrupt', 'Invented Interrupt'),
  invented('dk-prophet', 'event', 'Invented Vision', 'Prophet.'),
];

interface Deal {
  crew: string[];
  extra?: CardInstance[];
  dilemmaType?: string;
  press?: boolean;
}
// `?fixture=bot-resolve-becalmed` with `crew` and `extra` at the end of Bilana System's crew, the draw deck set to
// `DRAW_DECK`, and Becalmed of `dilemmaType`. `press`: the resolve is pressed, so the dilemma is faced.
function deal({ crew, extra = [], dilemmaType, press = false }: Deal): GameState {
  const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { crew: crew.map(rowOf) });
  const top = table.dilemmaStack[0];
  const dealt: TableState = {
    ...table,
    score: 20,
    drawDeck: DRAW_DECK,
    dilemmaStack: dilemmaType
      ? [{ ...top, card: { ...top.card!, dilemmatype: dilemmaType } }, ...table.dilemmaStack.slice(1)]
      : table.dilemmaStack,
    missions: table.missions.map((m, i) =>
      i === 2 ? { ...m, ships: m.ships.map((sh, j) => (j === 0 ? { ...sh, crew: [...(sh.crew ?? []), ...extra] } : sh)) } : m,
    ),
  };
  const s = initialGameState(dealt);
  return press ? run(s, botResolveStepOf(s)!.press) : s;
}
const crewOf = (t: TableState) => t.missions[2].ships[0].crew!;
const idOf = (t: TableState, name: string) => crewOf(t).find((c) => nameOf(c) === name)!.id;

describe('the definitions (#2976)', () => {
  it.each(Object.entries(CLAUSES))('%s quotes its clause', (title, clause) => {
    expect(rowOf(title).gametext).toContain(clause.toLowerCase());
    expect(cardDefinitionOf(title)!.abilities.map((a) => a.clause)).toContain(clause);
  });

  it.each([
    [KHOD, 'space'],
    [KRAS, 'planet'],
  ])('%s excludes himself alone while he faces a %s dilemma', (title, type) => {
    const [row] = attemptAbilitiesOfTitle(title);
    expect(row).toMatchObject({ window: 'facingDilemma', facedDilemma: { type }, text: CLAUSES[title] });
    expect(row.source).toBeUndefined();
    expect(row.steps).toEqual([{ kind: 'changeSelection', to: 'excludeChosen', until: 'dilemma', self: true }]);
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it.each([
    [TELFER, 'self', [{ kind: 'score', points: -5 }]],
    [SURMAK, 'self', [{ kind: 'score', points: -5 }]],
    [ORB, 'table', undefined],
  ])('%s is a row of the facing, once each turn', (title, source, useCost) => {
    const [row] = triggerRowsOf(title);
    expect(row).toMatchObject({ source, may: true, event: { kind: 'facingDilemma' }, limit: { per: 'turn' } });
    expect(row.useCost).toEqual(useCost);
    expect(row.steps.map((s) => s.kind)).toEqual(['download', 'shuffle']);
  });
});

describe('Khod and Kras (#2976), "you may exclude him from any random selections"', () => {
  const targetsOf = (s: GameState, name: string) =>
    facingDilemmaOffersOf(s)
      .filter((o) => o.name === name)
      .map((o) => o.targetId);

  it('offers each only himself at a dual dilemma, and leaves him out of its selections', () => {
    const state = deal({ crew: [KHOD, KRAS] });
    const khod = idOf(state.table, KHOD);
    expect(targetsOf(state, KHOD)).toEqual([khod]);
    expect(targetsOf(state, KRAS)).toEqual([idOf(state.table, KRAS)]);
    const used = run(state, { type: 'useAttemptAbility', id: khod, index: 0, targetId: khod });
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ title: KHOD, selection: 'excludeChosen', excluded: khod, untilDilemma: top.id }),
    ]);
    expect(used.table.attempt!.revealSnapshot!.picks!.flat()).not.toContain(khod);
    expect(targetsOf(used, KHOD)).toEqual([]);
  });

  it('offers Khod only at a space dilemma and Kras only at a planet dilemma', () => {
    const space = deal({ crew: [KHOD, KRAS], dilemmaType: 'S' });
    expect(targetsOf(space, KHOD)).toHaveLength(1);
    expect(targetsOf(space, KRAS)).toEqual([]);
    const planet = deal({ crew: [KHOD, KRAS], dilemmaType: 'P' });
    expect(targetsOf(planet, KHOD)).toEqual([]);
    expect(targetsOf(planet, KRAS)).toHaveLength(1);
  });
});

describe('the downloads (#2976), while a dilemma is faced', () => {
  const offers = (s: GameState, name: string) => pendingTriggersOf(s).filter((o) => o.name === name);

  it('William Telfer loses 5 points to download an interrupt, once each turn', () => {
    const s = deal({ crew: [TELFER], press: true });
    const [offer] = offers(s, TELFER);
    expect(offer).toBeDefined();
    const used = run(s, { type: 'useTrigger', target: offer.target });
    expect(used.table.score).toBe(15);
    // Only the interrupt can be taken.
    expect(run(used, { type: 'effectStep', ids: ['dk-event'] } as GameAction)).toBe(used);
    const taken = run(used, { type: 'effectStep', ids: ['dk-interrupt'] } as GameAction);
    expect(taken.table.hand.map((c) => c.id)).toContain('dk-interrupt');
    expect(taken.table.drawDeck.map((c) => c.id)).not.toContain('dk-interrupt');
    expect(offers(taken, TELFER)).toEqual([]);
  });

  it('Surmak Ren is offered only with two other Bajoran Resistance personnel facing the dilemma', () => {
    expect(offers(deal({ crew: [SURMAK], extra: [resistance('br1')], press: true }), SURMAK)).toEqual([]);
    const s = deal({ crew: [SURMAK], extra: [resistance('br1'), resistance('br2')], press: true });
    const [offer] = offers(s, SURMAK);
    expect(offer).toBeDefined();
    const taken = run(s, { type: 'useTrigger', target: offer.target }, { type: 'effectStep', ids: ['dk-interrupt'] } as GameAction);
    expect(taken.table.score).toBe(15);
    expect(taken.table.hand.map((c) => c.id)).toContain('dk-interrupt');
  });

  it('Orb of the Emissary in the crew facing the dilemma downloads a Prophet card, once each turn', () => {
    const orb: CardInstance = { id: 'orb', card: rowOf(ORB), face: 'up' };
    const s = deal({ crew: [], extra: [orb], press: true });
    const [offer] = offers(s, ORB);
    expect(offer).toBeDefined();
    const used = run(s, { type: 'useTrigger', target: offer.target });
    expect(used.table.score).toBe(20);
    expect(run(used, { type: 'effectStep', ids: ['dk-interrupt'] } as GameAction)).toBe(used);
    const taken = run(used, { type: 'effectStep', ids: ['dk-prophet'] } as GameAction);
    expect(taken.table.hand.map((c) => c.id)).toContain('dk-prophet');
    expect(offers(taken, ORB)).toEqual([]);
  });

  it('Orb of the Emissary is not offered from another mission', () => {
    const orb: CardInstance = { id: 'orb', card: rowOf(ORB), face: 'up' };
    const base = deal({ crew: [], press: true });
    const s: GameState = {
      ...base,
      table: { ...base.table, missions: base.table.missions.map((m, i) => (i === 0 ? { ...m, awayTeam: [...m.awayTeam, orb] } : m)) },
    };
    expect(offers(s, ORB)).toEqual([]);
  });
});
