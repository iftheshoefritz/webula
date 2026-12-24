// Issue #2866 (batch 4c-3 of #2763): Laavros Kreetassan Civil Servant, on the real table of a bot reveal. "When a
// personnel present who has a cost of 4 or more is killed by a dilemma, you may stop this personnel to download a
// personnel of the same affiliation as that killed personnel and place him or her with this personnel. That personnel
// joins the mission attempt."
//
// The kill is an invented dilemma model under a real title, as `killedAndReturnedInterrupts.test.ts` puts one, and the
// killed and downloaded personnel are invented.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { preventableSubjectsOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { triggerUseNeedsPick } from '../../../app/decks/practice/triggerUsePick';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const LAAVROS = 'Laavros Kreetassan Civil Servant';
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
const ENSIGN = invented('Invented Ensign', { affiliation: 'federation', cost: '5' });
const ARCHON = invented('Invented Archon', { affiliation: 'cardassian', cost: '3' });
const ADMIRAL = invented('Invented Admiral', { affiliation: 'federation', cost: '3' });

const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const withTable = (s: GameState, table: TableState): GameState => ({ ...s, table });
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState) => triggerWindowOf(s)?.offers.find((o) => o.name === LAAVROS);
const attempting = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;

// The table after the dilemma's Resolve killed the last `killed` of the crew, Laavros first in it, with an invented
// Cardassian and an invented Federation personnel at the bottom of the draw deck.
const killedBy = (killed: object[], before: object[] = []): GameState => {
  (REGISTRY as Map<string, unknown>).set(TITLE, killsLast(killed.length));
  const crew = [rowNamed(LAAVROS), ...before, ...killed];
  const { table } = dealRevealFixtureWithDeck(KILLING, true, { crew, hand: [], core: [] });
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  const deck = [
    { ...table.drawDeck[0], id: 'archon', card: ARCHON },
    { ...table.drawDeck[0], id: 'admiral', card: ADMIRAL },
  ] as CardInstance[];
  let s: GameState = { ...initialGameState({ ...table, drawDeck: [...table.drawDeck, ...deck] }), log: [flip] };
  const names = killed.map((c) => (c as { originalName: string }).originalName);
  const inDiscard = () => names.every((n) => s.table.discard.some((d) => d.card?.originalName === n));
  for (let i = 0; i < 3 && !inDiscard(); i++) s = dispatch(s, botResolveStepOf(s)!.press);
  expect(inDiscard()).toBe(true);
  return s;
};

describe('the definition (#2866)', () => {
  it('quotes the whole card text', () => {
    const said = cardDefinitionOf(LAAVROS)!.abilities.map((a) => a.clause);
    expect(said.join(' ').toLowerCase()).toBe(String(rowNamed(LAAVROS).gametext).trim());
  });
});

describe('Laavros Kreetassan Civil Servant (#2866)', () => {
  it('stops himself to download a personnel of the killed personnel’s affiliation, who joins the attempt', () => {
    const s = killedBy([LEGATE]);
    const offer = offerOf(s)!;
    expect(offer).toBeDefined();
    expect(triggerUseNeedsPick(offer, s.table)).toBe(false);
    const laavros = idOf(attempting(s), LAAVROS);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(findInstanceAnywhere(used.table, laavros)?.instance.stopped).toBe(true);
    // Only a Cardassian: the Federation personnel is refused.
    expect(dispatch(used, { type: 'effectStep', ids: ['admiral'] }).table).toBe(used.table);
    const done = dispatch(used, { type: 'effectStep', ids: ['archon'] });
    expect(findInstanceAnywhere(done.table, 'archon')?.zone).toEqual(findInstanceAnywhere(done.table, laavros)?.zone);
    expect(attempting(done).map((c) => c.id)).toContain('archon');
    expect(findInstanceAnywhere(done.table, 'archon')?.instance.stopped).toBeFalsy();
  });

  it('is not offered for a personnel of cost less than 4', () => {
    expect(offerOf(killedBy([GUL]))).toBeUndefined();
  });

  it('is not offered when he is stopped', () => {
    const s = killedBy([LEGATE]);
    const laavros = idOf(attempting(s), LAAVROS);
    const stop = (c: CardInstance) => (c.id === laavros ? { ...c, stopped: true } : c);
    const table = {
      ...s.table,
      missions: s.table.missions.map((m) => ({ ...m, ships: m.ships.map((sh) => ({ ...sh, crew: sh.crew?.map(stop) })) })),
    };
    expect(offerOf(withTable(s, table))).toBeUndefined();
  });

  it('asks which personnel when one action killed two of cost 4 or more, and reads that one’s affiliation', () => {
    const s = killedBy([LEGATE, GUL, ENSIGN]);
    const offer = offerOf(s)!;
    const [legate, ensign] = [idOf(s.table.discard, 'Invented Legate'), idOf(s.table.discard, 'Invented Ensign')];
    expect([...preventableSubjectsOf(offer, s.table)].sort()).toEqual([legate, ensign].sort());
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, subject: ensign });
    expect(dispatch(used, { type: 'effectStep', ids: ['archon'] }).table).toBe(used.table);
    const done = dispatch(used, { type: 'effectStep', ids: ['admiral'] });
    expect(attempting(done).map((c) => c.id)).toContain('admiral');
  });
});
