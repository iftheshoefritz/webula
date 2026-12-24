// Issue #2961 (part 8c-2 of #2767): a dilemma's pending brig, removal from the game, or return to the pile.
//
// Roga Danar Decorated Subhadar: "When this personnel is about to be placed in a brig, place him on top of his owner's
// deck instead."
// Greer: "When this personnel is about to be removed from the game, if he is present with three non-Human [SF]
// personnel, you may download an interrupt."
// Sybok Fanatical Missionary: "When a dilemma that this personnel is facing is about to be returned to its owner's
// dilemma pile, you may remove that dilemma from the game. You may do this only once each turn."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15). "Some response actions are mandatory. These are written
// without the word "may"" (p. 15).
//
// The personnel are invented, on Anneli's row, beside the real cards; the brig and the removal are invented dilemma
// models under a real title, as `dilemmaStopPrevents5b3.test.ts` puts one. Ostensible Malfunction returns to the pile,
// as in `killedAndReturnedInterrupts.test.ts`.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { aboutToReturnTriggersOf, aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ROGA = 'Roga Danar Decorated Subhadar';
const GREER = 'Greer';
const SYBOK = 'Sybok Fanatical Missionary';

const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const RETURNING = { title: 'Ostensible Malfunction', collectorsInfo: '65V003' };
// Places the last unstopped personnel of the group in the bot's brig.
const brigs = dilemmaList();
brigs.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.brig([u[u.length - 1]]);
});
// Removes the last unstopped personnel of the group from the game.
const removes = dilemmaList();
removes.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.removeFromGame([u[u.length - 1]]);
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, [DS9], not unique, no keyword).
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const COMMON = invented('Invented Common', {});
const sf = (n: number, species = 'Vulcan') =>
  invented(`Invented Starfleet ${n}`, { affiliation: 'starfleet', species: species.toLowerCase() });
const HUMAN_SF = invented('Invented Human', { affiliation: 'starfleet', species: 'human' });

const TEXT = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

const allOf = (t: TableState): CardInstance[] =>
  t.missions.flatMap((slot) => [...slot.awayTeam, ...slot.ships.flatMap((sh) => sh.crew ?? [])]);

const flipOf = (table: TableState) =>
  ({
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  }) as never;
// The revealed dilemma with `crew` as the attempting crew, the last one its subject.
const deal = (model: unknown, crew: object[], hand: object[] = []): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand });
  return { ...initialGameState(table), log: [flipOf(table)] };
};
const dealReturning = (crew: object[]): GameState => {
  const { table } = dealRevealFixtureWithDeck(RETURNING, true, { crew, core: [] });
  return { ...initialGameState(table), log: [flipOf(table)] };
};
const idOf = (s: GameState, name: string) => allOf(s.table).find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const returnOffer = (s: GameState, name: string) => aboutToReturnTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};

describe('the definitions (#2961)', () => {
  it.each([ROGA, GREER, SYBOK])('%s: its ability quotes the whole card text', (title) => {
    expect(TEXT(title).toLowerCase()).toBe(String(rowNamed(title).gametext).trim());
  });

  it('Roga Danar is a mandatory prevent of his own brig, with the top of the deck instead', () => {
    expect(cardDefinitionOf(ROGA)!.abilities[0]).toMatchObject({ opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(ROGA)[0]).toMatchObject({ may: false, instead: 'topOfDeck', event: { kind: 'aboutTo', self: true } });
  });

  it('Greer is an optional response, not a prevent; Sybok is once each turn', () => {
    expect(cardDefinitionOf(GREER)!.abilities[0]).toMatchObject({ opens: { when: 'dilemma.action' }, response: 'other' });
    expect(triggerRowsOf(GREER)[0]).toMatchObject({ may: true, steps: [{ kind: 'download' }, { kind: 'shuffle' }] });
    expect(triggerRowsOf(SYBOK)[0]).toMatchObject({ may: true, limit: ONCE_EACH_TURN, event: { kind: 'aboutToReturn' } });
  });
});

describe('Roga Danar Decorated Subhadar (#2961)', () => {
  it('goes on top of the draw deck instead of the brig, and the Resolve skips him', () => {
    const s = deal(brigs.models[0], [COMMON, rowNamed(ROGA)]);
    const roga = idOf(s, ROGA);
    const offer = offerOf(s, ROGA)!;
    expect(offer).toBeDefined();
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(used.table.drawDeck[0].id).toBe(roga);
    const done = pressAll(used);
    expect(done.table.drawDeck[0].id).toBe(roga);
    expect(done.table.brig.some((c) => c.id === roga)).toBe(false);
    expect(done.log.map(logEntryText).join('\n')).toContain('put on top of the draw deck instead');
  });

  it('is not offered when another personnel is about to be placed in the brig, nor on a removal', () => {
    expect(offerOf(deal(brigs.models[0], [rowNamed(ROGA), COMMON]), ROGA)).toBeUndefined();
    expect(offerOf(deal(removes.models[0], [COMMON, rowNamed(ROGA)]), ROGA)).toBeUndefined();
  });
});

describe('Greer (#2961)', () => {
  const INTERRUPT = invented('Invented Interrupt', { type: 'interrupt' });

  it('with three non-Human [SF] personnel present, downloads an interrupt, and is removed from the game', () => {
    const s = deal(removes.models[0], [sf(1), sf(2), sf(3), rowNamed(GREER)]);
    const greer = idOf(s, GREER);
    const interrupt = { ...s.table.drawDeck[0], id: 'interrupt', card: INTERRUPT } as CardInstance;
    const dealt = { ...s, table: { ...s.table, drawDeck: [...s.table.drawDeck, interrupt] } };
    const used = dispatch(dealt, { type: 'useTrigger', target: offerOf(dealt, GREER)!.target });
    expect(pendingTriggerOf(used)?.stage.lead.kind).toBe('download');
    const downloaded = dispatch(used, { type: 'effectStep', ids: ['interrupt'] });
    expect(findInstanceAnywhere(downloaded.table, 'interrupt')?.zone).toBe('hand');
    const done = pressAll(pendingTriggerOf(downloaded) ? dispatch(downloaded, { type: 'effectStep' }) : downloaded);
    expect(findInstanceAnywhere(done.table, greer)?.instance.removedFromGame).toBe(true);
  });

  it('is not offered with a Human among the three, with two, or on the removal of another personnel', () => {
    expect(offerOf(deal(removes.models[0], [sf(1), sf(2), HUMAN_SF, rowNamed(GREER)]), GREER)).toBeUndefined();
    expect(offerOf(deal(removes.models[0], [sf(1), sf(2), COMMON, rowNamed(GREER)]), GREER)).toBeUndefined();
    expect(offerOf(deal(removes.models[0], [sf(1), sf(2), sf(3), rowNamed(GREER), COMMON]), GREER)).toBeUndefined();
    expect(offerOf(deal(removes.models[0], [sf(1), sf(2), sf(3), rowNamed(GREER)]), GREER)).toBeDefined();
  });
});

describe('Sybok Fanatical Missionary (#2961)', () => {
  it('removes the returning dilemma he faces from the game, which ends its Resolve with no return', () => {
    const s = dealReturning([rowNamed(SYBOK)]);
    const top = s.table.dilemmaStack[0];
    const offer = returnOffer(s, SYBOK)!;
    expect(offer).toBeDefined();
    const used = dispatch(s, { type: 'useTrigger', target: offer.target });
    expect(findInstanceAnywhere(used.table, top.id)).toMatchObject({ zone: 'discard', instance: { removedFromGame: true } });
    expect(used.table.dilemmaPile.some((c) => c.id === top.id)).toBe(false);
    expect(used.table.attempt?.revealSnapshot?.resolved).toBe(true);
  });

  it('is not offered when he does not face the dilemma, nor a second time that turn', () => {
    expect(returnOffer(dealReturning([COMMON]), SYBOK)).toBeUndefined();
    const s = dealReturning([rowNamed(SYBOK)]);
    const used = dispatch(s, { type: 'useTrigger', target: returnOffer(s, SYBOK)!.target });
    const again = dealReturning([rowNamed(SYBOK)]);
    // The same turn, after the first use, by the same Sybok: the log holds the use.
    const sybok = idOf(again, SYBOK);
    const uses = used.log.map((e) => (e.kind === 'triggerUsed' ? { ...e, target: { ...e.target, source: sybok } } : e));
    const later: GameState = { ...again, log: [...uses, flipOf(again.table)] };
    expect(returnOffer(later, SYBOK)).toBeUndefined();
    expect(returnOffer(again, SYBOK)).toBeDefined();
  });
});
