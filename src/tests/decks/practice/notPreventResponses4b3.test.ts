// Issue #2882 (part 4b-3 of #2803): a response to a dilemma's kill that does not prevent it.
//
// Sito Jaxa Undercover "Terrorist": "When this personnel is about to be captured or killed, you may take a [TNG] card
// from your discard pile into hand."
// William T. Riker Skilled Commander: "When your Leadership personnel present is killed by a dilemma, you may discard
// two cards from your hand to download a [TNG] personnel."
//
// The kills and the capture are an invented dilemma model under a real title, as `aboutToKillInterrupts.test.ts` puts
// one, and the other personnel are invented, on Anneli's row.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, triggerWindowOf } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const SITO = 'Sito Jaxa Undercover "Terrorist"';
const RIKER = 'William T. Riker Skilled Commander';

const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
// Kills, or places in the brig, the last unstopped personnel of the group.
const lastOf = (op: 'kill' | 'brig') => {
  const { models, dilemma } = dilemmaList();
  dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
    const u = s.unstopped();
    s[op]([u[u.length - 1]]);
  });
  return models[0];
};
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

// The fixture's rows keep the doubled quotes of the TSV, Undercover ""Terrorist"", which the page's parse reads as one.
const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName.replace(/""/g, '"') === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, name: name.toLowerCase(), originalName: name, count: 1 };
};
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const COMMON = invented('Invented Common', {});
const LEADER = invented('Invented Leader', { skills: 'leadership' });
const TNG_EVENT = invented('Invented TNG Event', { type: 'event', icons: '[tng]' });
const TNG_PERSONNEL = invented('Invented TNG Personnel', { icons: '[stf][tng]' });

const TEXT = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const withTable = (s: GameState, table: TableState): GameState => ({ ...s, table });
const instance = (s: GameState, id: string, card: object) => ({ ...s.table.hand[0], id, card }) as CardInstance;
const allOf = (t: TableState): CardInstance[] =>
  t.missions.flatMap((slot) => [...slot.awayTeam, ...slot.ships.flatMap((sh) => sh.crew ?? [])]);
const idOf = (s: GameState, name: string) => allOf(s.table).find((c) => c.card?.originalName === name)!.id;
const stopAll = (t: TableState, name: string): TableState => {
  const mark = (cards: CardInstance[]) => cards.map((c) => (c.card?.originalName === name ? { ...c, stopped: true } : c));
  return {
    ...t,
    missions: t.missions.map((slot) => ({
      ...slot,
      awayTeam: mark(slot.awayTeam),
      ships: slot.ships.map((sh) => ({ ...sh, crew: mark(sh.crew ?? []) })),
    })),
  };
};

// The revealed dilemma with `crew` as the attempting crew, its last unstopped one the subject.
const deal = (model: unknown, crew: object[], hand: object[] = [COMMON, COMMON, COMMON], stopped?: string): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand: hand.map((c) => ({ ...c, count: 1 })), core: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  return { ...initialGameState(stopped ? stopAll(table, stopped) : table), log: [flip] };
};

describe('the definitions (#2882)', () => {
  it.each([SITO, RIKER])('%s: an optional response that does not prevent, quoting the card text', (title) => {
    expect(rowNamed(title).gametext).toContain(TEXT(title).toLowerCase());
    const row = triggerRowsOf(title)[0];
    expect(row.may).toBe(true);
    expect(row.preventsOne).toBeFalsy();
    expect(row.preventsEach).toBeFalsy();
  });
});

describe('Sito Jaxa Undercover "Terrorist" (#2882)', () => {
  const sitoOffer = (s: GameState) => aboutToTriggersOf(s).find((o) => o.name === SITO);
  const withDiscard = (s: GameState) =>
    withTable(s, { ...s.table, discard: [instance(s, 'tng-event', TNG_EVENT), instance(s, 'common', COMMON)] });

  it('takes a [TNG] card from the discard pile into the hand, and is killed', () => {
    const s = withDiscard(deal(lastOf('kill'), [COMMON, rowNamed(SITO)]));
    const sito = idOf(s, SITO);
    const used = dispatch(s, { type: 'useTrigger', target: sitoOffer(s)!.target });
    expect(dispatch(used, { type: 'effectStep', ids: ['common'] }).table).toBe(used.table);
    const taken = dispatch(used, { type: 'effectStep', ids: ['tng-event'] });
    expect(findInstanceAnywhere(taken.table, 'tng-event')?.zone).toBe('hand');
    let done = taken;
    for (let i = 0; i < 5 && findInstanceAnywhere(done.table, sito)?.zone !== 'discard' && botResolveStepOf(done); i++)
      done = gameReducer(done, botResolveStepOf(done)!.press);
    expect(findInstanceAnywhere(done.table, sito)?.zone).toBe('discard');
  });

  it('is offered on a capture, and not when another personnel is about to be killed', () => {
    expect(sitoOffer(withDiscard(deal(lastOf('brig'), [COMMON, rowNamed(SITO)])))).toBeDefined();
    expect(sitoOffer(withDiscard(deal(lastOf('kill'), [rowNamed(SITO), COMMON])))).toBeUndefined();
  });
});

describe('William T. Riker Skilled Commander (#2882)', () => {
  // The table after the dilemma's Resolve killed the last of `crew`, with a [TNG] personnel in the draw deck.
  const killed = (crew: object[], stopped?: string): GameState => {
    let s = deal(lastOf('kill'), crew, [COMMON, COMMON, COMMON], stopped);
    const victim = (crew[crew.length - 1] as { originalName: string }).originalName;
    const inDiscard = () => s.table.discard.some((d) => d.card?.originalName === victim);
    for (let i = 0; i < 3 && !inDiscard(); i++) s = dispatch(s, botResolveStepOf(s)!.press);
    expect(inDiscard()).toBe(true);
    return withTable(s, { ...s.table, drawDeck: [...s.table.drawDeck, instance(s, 'tng-personnel', TNG_PERSONNEL)] });
  };
  const rikerOffer = (s: GameState) => triggerWindowOf(s)?.offers.find((o) => o.name === RIKER);

  it('discards two cards from the hand to download a [TNG] personnel when a Leadership personnel present is killed', () => {
    const s = killed([rowNamed(RIKER), LEADER]);
    const paid = s.table.hand.slice(0, 2).map((c) => c.id);
    const used = dispatch(s, { type: 'useTrigger', target: rikerOffer(s)!.target, ids: paid });
    expect(paid.map((id) => findInstanceAnywhere(used.table, id)?.zone)).toEqual(['discard', 'discard']);
    const done = dispatch(used, { type: 'effectStep', ids: ['tng-personnel'] });
    expect(findInstanceAnywhere(done.table, 'tng-personnel')?.zone).toBe('hand');
  });

  it('is not offered for a killed personnel without Leadership, nor while Riker is stopped', () => {
    expect(rikerOffer(killed([rowNamed(RIKER), COMMON]))).toBeUndefined();
    expect(rikerOffer(killed([rowNamed(RIKER), COMMON, LEADER], RIKER))).toBeUndefined();
    expect(rikerOffer(killed([rowNamed(RIKER), COMMON, LEADER]))).toBeDefined();
  });
});
