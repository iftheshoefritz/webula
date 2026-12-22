// Issue #2637 (batch 13b-2 of #2361): Ambitious Intellect, Shri-tal and We're Everywhere, on the real table of a bot
// reveal. "All interrupt response actions are optional." (Rulebook v4, Glossary › actions › Response actions, p. 15)
//
// Ostensible Malfunction, revealed at Bilana System, returns to the dilemma pile. The kills are an invented dilemma model
// under a real title, as `aboutToKillInterrupts.test.ts` puts one, and the killed personnel are invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { availableOrdersOf, pendingOrderOf } from '../../../app/decks/practice/game/pending';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToReturnTriggersOf, preventableSubjectsOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick, triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const INTELLECT = 'Ambitious Intellect';
const SHRI_TAL = 'Shri-tal';
const EVERYWHERE = "We're Everywhere";
const RETURNING = { title: 'Ostensible Malfunction', collectorsInfo: '65V003' };
const TITLE = 'Emergency Surgery';
const KILLING = { title: TITLE, collectorsInfo: '67V005' };

// Kills the last `count` personnel facing it.
const killsLast = (count: number) => {
  const { models, dilemma } = dilemmaList();
  dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
    s.kill(s.unstopped().slice(-count));
  });
  return models[0];
};
const real = REGISTRY.get(TITLE)!;
afterEach(() => (REGISTRY as Map<string, unknown>).set(TITLE, real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const GUL = invented('Invented Gul', { affiliation: 'cardassian', cost: '2' });
const LEGATE = invented('Invented Legate', { affiliation: 'cardassian', cost: '4' });
const BYSTANDER = invented('Invented Bystander', { cost: '3' });
const CHANGELING = invented('Invented Changeling', { keywords: 'shape-shifter' });
const GENIUS = invented('Invented Genius', { keywords: 'genetically enhanced' });

const rows = (cards: (string | object)[]) => cards.map((c) => (typeof c === 'string' ? rowNamed(c) : c));
const deal = (dilemma: typeof KILLING, hand: (string | object)[], crew: object[] = []): GameState => {
  const { table } = dealRevealFixtureWithDeck(dilemma, true, { crew, hand: rows(hand), core: [] });
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string) => triggerWindowOf(s)?.offers.find((o) => o.name === name);
const returnOffer = (s: GameState, name: string) => aboutToReturnTriggersOf(s).find((o) => o.name === name);
const withTable = (s: GameState, table: TableState): GameState => ({ ...s, table });
// The table after the dilemma's Resolve killed `crew`, dealt at the end of the crew.
const killed = (hand: (string | object)[], crew: (typeof GUL)[]): GameState => {
  (REGISTRY as Map<string, unknown>).set(TITLE, killsLast(crew.length));
  let s = deal(KILLING, hand, crew);
  const inDiscard = () => crew.every((c) => s.table.discard.some((d) => d.card?.originalName === c.originalName));
  for (let i = 0; i < 3 && !inDiscard(); i++) s = dispatch(s, botResolveStepOf(s)!.press);
  expect(inDiscard()).toBe(true);
  return s;
};

describe('the definitions (#2637)', () => {
  it.each([INTELLECT, SHRI_TAL, EVERYWHERE])('%s: its abilities quote the whole card text', (title) => {
    const said = cardDefinitionOf(title)!.abilities.map((a) => a.clause);
    expect(said.join(' ').toLowerCase()).toBe(String(rowNamed(title).gametext).trim());
  });
});

describe('Shri-tal (#2637)', () => {
  it('is offered when a dilemma kills a [Car] personnel, and draws cards equal to the printed cost', () => {
    const s = killed([SHRI_TAL], [LEGATE]);
    const offer = offerOf(s, SHRI_TAL)!;
    expect(triggerUseNeedsPick(offer, s.table)).toBe(false);
    const card = idOf(s.table.hand, SHRI_TAL);
    const top = s.table.drawDeck.slice(0, 4).map((c) => c.id);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(used.table.hand.map((c) => c.id)).toEqual(expect.arrayContaining(top));
    expect(used.table.drawDeck).toHaveLength(s.table.drawDeck.length - 4);
    expect(findInstanceAnywhere(used.table, card)?.zone).toBe('discard');
  });

  it('is not offered for a personnel of another affiliation', () => {
    expect(offerOf(killed([SHRI_TAL], [BYSTANDER]), SHRI_TAL)).toBeUndefined();
  });

  it('draws what a short draw deck holds', () => {
    const s = killed([SHRI_TAL], [LEGATE]);
    const short = withTable(s, { ...s.table, drawDeck: s.table.drawDeck.slice(0, 2) });
    const used = dispatch(short, { type: 'useTrigger', target: offerOf(short, SHRI_TAL)!.target });
    expect(used.table.drawDeck).toHaveLength(0);
    expect(used.table.hand).toHaveLength(short.table.hand.length - 1 + 2);
  });

  it('asks which [Car] personnel when one action killed two, and draws that one’s cost', () => {
    const s = killed([SHRI_TAL], [GUL, BYSTANDER, LEGATE]);
    const offer = offerOf(s, SHRI_TAL)!;
    const [gul, legate] = [idOf(s.table.discard, 'Invented Gul'), idOf(s.table.discard, 'Invented Legate')];
    expect([...preventableSubjectsOf(offer, s.table)].sort()).toEqual([gul, legate].sort());
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    // Refused with no name, and for the personnel who is not [Car].
    expect(dispatch(s, { type: 'useTrigger', target: offer.target }).table).toBe(s.table);
    const bystander = idOf(s.table.discard, 'Invented Bystander');
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, subject: bystander }).table).toBe(s.table);
    const actions: GameAction[] = [];
    triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), (a) => actions.push(a))!.onPay([gul]);
    const used = dispatch(s, actions[0]);
    expect(used.table.drawDeck).toHaveLength(s.table.drawDeck.length - 2);
  });
});

describe("We're Everywhere (#2637)", () => {
  it('is offered when a Shape-shifter is killed, and downloads a Shape-shifter into the hand', () => {
    const s = killed([EVERYWHERE], [CHANGELING]);
    const card = idOf(s.table.hand, EVERYWHERE);
    const founder = {
      ...s.table.drawDeck[0],
      id: 'founder',
      card: { ...invented('Invented Founder', { keywords: 'founder. shape-shifter' }) },
    };
    const dealt = withTable(s, { ...s.table, drawDeck: [...s.table.drawDeck, founder as CardInstance] });
    const used = dispatch(dealt, { type: 'useTrigger', target: offerOf(dealt, EVERYWHERE)!.target });
    const other = used.table.drawDeck[0].id;
    expect(dispatch(used, { type: 'effectStep', ids: [other] }).table).toBe(used.table);
    const done = dispatch(used, { type: 'effectStep', ids: ['founder'] });
    expect(findInstanceAnywhere(done.table, 'founder')?.zone).toBe('hand');
    expect(findInstanceAnywhere(done.table, card)?.zone).toBe('discard');
  });

  it('is not offered for a personnel who is not a Shape-shifter', () => {
    expect(offerOf(killed([EVERYWHERE], [BYSTANDER]), EVERYWHERE)).toBeUndefined();
  });
});

describe('Ambitious Intellect (#2637)', () => {
  it('is offered on the return only with a Genetically Enhanced personnel in hand', () => {
    expect(returnOffer(deal(RETURNING, [INTELLECT, GENIUS]), INTELLECT)).toBeDefined();
    expect(returnOffer(deal(RETURNING, [INTELLECT, BYSTANDER]), INTELLECT)).toBeUndefined();
  });

  it('discards the personnel and removes the dilemma from the game, which ends its Resolve with no return', () => {
    const s = deal(RETURNING, [INTELLECT, GENIUS]);
    const top = s.table.dilemmaStack[0];
    const [card, genius] = [idOf(s.table.hand, INTELLECT), idOf(s.table.hand, 'Invented Genius')];
    const used = dispatch(s, { type: 'useTrigger', target: returnOffer(s, INTELLECT)!.target, ids: [genius] });
    expect(findInstanceAnywhere(used.table, top.id)).toMatchObject({ zone: 'discard', instance: { removedFromGame: true } });
    expect(used.table.dilemmaPile.some((c) => c.id === top.id)).toBe(false);
    expect(used.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(findInstanceAnywhere(used.table, genius)?.zone).toBe('discard');
    expect(findInstanceAnywhere(used.table, card)?.zone).toBe('discard');
  });

  // The orders segment, no attempt, with `captives` in the player's brig, and the mission of slot 1 a headquarters.
  const ordersTable = (captives: object[]): GameState => {
    const s = deal(RETURNING, [INTELLECT, GENIUS]);
    const missions = s.table.missions.map((m, i) =>
      i === 1 ? { ...m, mission: { ...m.mission!, card: { ...m.mission!.card!, missiontype: 'h' } } } : m,
    );
    const brig = captives.map((card, i) => ({ ...s.table.hand[0], id: `captive-${i}`, card }) as CardInstance);
    return { ...initialGameState({ ...s.table, missions, attempt: undefined, dilemmaStack: [], segment: 'orders', brig }), log: [] };
  };

  it('places the captive the player picks on their headquarters mission, for the same discard', () => {
    const s = ordersTable([GUL, BYSTANDER]);
    const [card, genius] = [idOf(s.table.hand, INTELLECT), idOf(s.table.hand, 'Invented Genius')];
    expect(availableOrdersOf(s).map((o) => o.instance.id)).toContain(card);
    const used = dispatch(s, { type: 'useOrder', id: card, order: 0, ids: [genius] });
    expect(pendingOrderOf(used)?.condition?.status).toBe('met');
    const done = dispatch(used, { type: 'effectStep', ids: ['captive-1'] });
    expect(done.table.missions[1].awayTeam.map((c) => c.id)).toContain('captive-1');
    expect(done.table.brig.map((c) => c.id)).toEqual(['captive-0']);
    expect(findInstanceAnywhere(done.table, genius)?.zone).toBe('discard');
  });
});
