// Issue #2851 (part 2 of #2801, batch 4a of #2763): the prevents of a dilemma's pending kill or capture from a card in
// play.
//
// Jean-Luc Picard Defense Counsel: "When a dilemma is about to capture or kill your Android present, you may stop this
// personnel to prevent that."
// Julian Bashir "Frontier" Physician: "When your other personnel present is about to be killed, you may stop this
// personnel and discard a card from hand to prevent that."
// Julian Bashir Man of Principle: "When your [E] personnel present is about to be killed, you may stop both this
// personnel and that personnel to prevent that."
// Kelby Industrious Engineer: "When this personnel is about to be killed by a dilemma that costs 3 or more, if you have
// no cards in your hand, you may stop this personnel instead."
// Ling Herculean Adjutant: "When your [NA] Genetically Enhanced personnel present is about to be captured or killed, you
// may stop this personnel to prevent that."
// Odo Vigilant Staffer: "When your [Pa] personnel present is about to be killed by a dilemma, you may return this
// personnel to his owner's hand to prevent that."
// Odo Wayward Link: "When your Bajoran present is about to be killed by a dilemma, you may stop him or her and this
// personnel to prevent that."
// Vash Duplicitous Damsel: "When this personnel is about to be captured or killed, if Jean-Luc Picard is present, you
// may lose 5 points to prevent that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15)
//
// The personnel about to be killed are invented, on Anneli's row; the dilemma is an invented model under a real title,
// as `aboutToKillFromPlay.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const PICARD = 'Jean-Luc Picard Defense Counsel';
const FRONTIER = 'Julian Bashir "Frontier" Physician';
const PRINCIPLE = 'Julian Bashir Man of Principle';
const KELBY = 'Kelby Industrious Engineer';
const LING = 'Ling Herculean Adjutant';
const VIGILANT = 'Odo Vigilant Staffer';
const WAYWARD = 'Odo Wayward Link';
const VASH = 'Vash Duplicitous Damsel';

// "Kill the last personnel.", "Stop the last personnel." or "Place the last personnel in the bot's brig."
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const last = (s: PlayState) => {
  const u = s.unstopped();
  return [u[u.length - 1]];
};
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.kill(last(s));
});
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.stop(last(s));
});
const brigs = dilemmaList();
brigs.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.brig(last(s));
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  // The file doubles a quote in a name, as `"Julian Bashir ""Frontier"" Physician"`, and the fixture reader keeps both.
  const row = cardData.find((r) => r.originalName.replace(/""/g, '"') === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, originalName: name, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, [DS9], not unique, no keyword).
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const COMMON = invented('Invented Common', { icons: '[Stf]', species: 'Human' });
const ANDROID = invented('Invented Android', { icons: '[Stf]', species: 'Android' });
const AUGMENT = invented('Invented Augment', { affiliation: 'Non-Aligned', icons: '[Stf]', keywords: 'Genetically Enhanced.' });
const FED_AUGMENT = invented('Invented Fed Augment', { affiliation: 'Federation', icons: '[Stf]', keywords: 'Genetically Enhanced.' });
const EARTH = invented('Invented Earth', { icons: '[E]' });
const PAST = invented('Invented Past', { icons: '[Pa]' });
const BAJORAN = invented('Invented Bajoran', { icons: '[Stf]', species: 'Bajoran' });
// A personnel titled Jean-Luc Picard: "When you name a card, you do so by card title only, not subtitle." (Glossary ›
// naming cards, p. 18)
const PICARD_TITLED = invented('Invented Picard', { title: 'jean-luc picard', icons: '[TNG]' });
// "While this personnel is facing a dilemma, he cannot be stopped."
const LORE = rowNamed('Lore The One');

// The revealed dilemma with `crew` at the end of the attempting crew, the last of them its subject, and `hand` after
// the fixture's hand. The fixture crew's own personnel are moved to the away team at the first mission, another group,
// so the crew is `crew` alone.
const deal = (model: unknown, crew: object[], hand: object[] = []): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand, core: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(crew.map((c) => (c as { originalName: string }).originalName));
  const moved = crewOf(table)
    .filter((c) => !ours.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  return { ...initialGameState(moved), log: [flip] };
};
const handOf = (...names: string[]) => names.map(rowNamed);
const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const crewId = (s: GameState, name: string) => idOf(crewOf(s.table), name);
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string, extra: { ids?: string[]; subject?: string } = {}) =>
  dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target, ...extra });
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const stoppedOf = (s: GameState, id: string) => !!findInstanceAnywhere(s.table, id)?.instance.stopped;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const elsewhere = (s: GameState, name: string): GameState => ({
  ...s,
  table: tableReducer(s.table, { type: 'move', id: crewId(s, name), to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
});
const withStopped = (s: GameState, id: string): GameState => ({
  ...s,
  table: tableReducer(s.table, { type: 'setStopped', ids: [id], stopped: true }),
});
const withDilemmaCost = (s: GameState, cost: number): GameState => {
  const [top, ...rest] = s.table.dilemmaStack;
  return { ...s, table: { ...s.table, dilemmaStack: [{ ...top, card: { ...top.card!, cost: String(cost) } }, ...rest] } };
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;

describe('the definitions (#2851)', () => {
  it.each([
    [
      PICARD,
      'When a dilemma is about to capture or kill your Android present, you may stop this personnel to prevent that.',
      'table',
      { preventsOne: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ],
    [
      FRONTIER,
      'When your other personnel present is about to be killed, you may stop this personnel and discard a card from hand to prevent that.',
      'table',
      {
        preventsOne: true,
        useCost: [
          { kind: 'stop', of: { kind: 'thisCard' } },
          { kind: 'discard', of: { kind: 'fromHand', count: 1 } },
        ],
      },
    ],
    [
      PRINCIPLE,
      'When your [E] personnel present is about to be killed, you may stop both this personnel and that personnel to prevent that.',
      'table',
      { preventsOne: true, instead: 'stop', insteadIsCost: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ],
    [
      KELBY,
      'When this personnel is about to be killed by a dilemma that costs 3 or more, if you have no cards in your hand, you may stop this personnel instead.',
      'self',
      { instead: 'stop', useCost: [] },
    ],
    [
      LING,
      'When your [NA] Genetically Enhanced personnel present is about to be captured or killed, you may stop this personnel to prevent that.',
      'table',
      { preventsOne: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ],
    [
      VIGILANT,
      "When your [Pa] personnel present is about to be killed by a dilemma, you may return this personnel to his owner's hand to prevent that.",
      'table',
      { preventsOne: true, useCost: [{ kind: 'return', of: { kind: 'thisCard' } }] },
    ],
    [
      WAYWARD,
      'When your Bajoran present is about to be killed by a dilemma, you may stop him or her and this personnel to prevent that.',
      'table',
      { preventsOne: true, instead: 'stop', insteadIsCost: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ],
    [
      VASH,
      'When this personnel is about to be captured or killed, if Jean-Luc Picard is present, you may lose 5 points to prevent that.',
      'self',
      { useCost: [{ kind: 'score', points: -5 }] },
    ],
  ])('%s: an optional prevent of a pending kill', (title, text, source, row) => {
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === text)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title).find((r) => r.text === text)).toMatchObject({
      source,
      may: true,
      event: { kind: 'aboutTo', byDilemma: true },
      ...row,
    });
  });

  it('gives the SS printing of Julian Bashir "Frontier" Physician the row of its title', () => {
    expect(triggerRowsOf('Julian Bashir "Frontier" Physician (SS)').map((r) => r.text)).toEqual(triggerRowsOf(FRONTIER).map((r) => r.text));
  });
});

describe('Jean-Luc Picard Defense Counsel (#2851)', () => {
  it.each([
    ['killed', kills],
    ['captured', brigs],
  ])('stops him to prevent the Android being %s', (_, list) => {
    const s = deal(list.models[0], [rowNamed(PICARD), ANDROID]);
    const [subject, picard] = [crewId(s, ANDROID.originalName), crewId(s, PICARD)];
    const used = take(s, PICARD);
    expect(stoppedOf(used, picard)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ ids: [subject] })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(done.table.botBrig.map((c) => c.id)).not.toContain(subject);
    expect(stoppedOf(done, subject)).toBe(false);
  });

  it('is not offered for a non-Android, on a stop, with him elsewhere or stopped', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(PICARD), COMMON]), PICARD)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [rowNamed(PICARD), ANDROID]), PICARD)).toBeUndefined();
    const s = deal(kills.models[0], [rowNamed(PICARD), ANDROID]);
    expect(offerOf(elsewhere(s, PICARD), PICARD)).toBeUndefined();
    expect(offerOf(withStopped(s, crewId(s, PICARD)), PICARD)).toBeUndefined();
  });
});

describe('Julian Bashir "Frontier" Physician (#2851)', () => {
  it('stops him and discards a card from hand to prevent the kill of another personnel', () => {
    const s = deal(kills.models[0], [rowNamed(FRONTIER), COMMON], [EARTH]);
    const [subject, bashir, card] = [crewId(s, COMMON.originalName), crewId(s, FRONTIER), idOf(s.table.hand, EARTH.originalName)];
    const used = take(s, FRONTIER, { ids: [card] });
    expect(stoppedOf(used, bashir)).toBe(true);
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(false);
  });

  it('is not offered for his own kill, with an empty hand, or while he cannot be stopped', () => {
    expect(offerOf(deal(kills.models[0], [COMMON, rowNamed(FRONTIER)], [EARTH]), FRONTIER)).toBeUndefined();
    const s = deal(kills.models[0], [rowNamed(FRONTIER), COMMON], [EARTH]);
    expect(offerOf(s, FRONTIER)).toBeDefined();
    expect(offerOf({ ...s, table: { ...s.table, hand: [] } }, FRONTIER)).toBeUndefined();
    // He cannot be stopped by dilemmas this turn, as Leap of Faith makes one (#2685).
    const timed = {
      title: 'Leap of Faith',
      sourceId: 'x',
      targetId: crewId(s, FRONTIER),
      changes: {},
      cannotBeStoppedByDilemmas: true as const,
    };
    expect(offerOf({ ...s, table: { ...s.table, turnTimed: [timed] } }, FRONTIER)).toBeUndefined();
  });
});

describe('Julian Bashir Man of Principle (#2851)', () => {
  it('stops him and the [E] personnel to prevent the kill', () => {
    const s = deal(kills.models[0], [rowNamed(PRINCIPLE), EARTH]);
    const [subject, bashir] = [crewId(s, EARTH.originalName), crewId(s, PRINCIPLE)];
    const used = take(s, PRINCIPLE);
    expect(stoppedOf(used, bashir)).toBe(true);
    expect(stoppedOf(used, subject)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    expect(zoneOf(pressAll(used), subject)).not.toBe('discard');
  });

  it('is not offered for a non-[E] personnel, for one who cannot be stopped, or on a capture', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(PRINCIPLE), COMMON]), PRINCIPLE)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [rowNamed(PRINCIPLE), { ...LORE, icons: '[E]' }]), PRINCIPLE)).toBeUndefined();
    expect(offerOf(deal(brigs.models[0], [rowNamed(PRINCIPLE), EARTH]), PRINCIPLE)).toBeUndefined();
  });
});

describe('Kelby Industrious Engineer (#2851)', () => {
  // The fixture deals a hand: `hand` is the whole of it.
  const emptied = (s: GameState, hand: object[]): GameState => (hand.length ? s : { ...s, table: { ...s.table, hand: [] } });
  const at3 = (crew: object[], hand: object[] = []) => withDilemmaCost(emptied(deal(kills.models[0], crew, hand), hand), 3);

  it('stops him instead of his kill, by a dilemma of cost 3 with the hand empty', () => {
    const s = at3([COMMON, rowNamed(KELBY)]);
    const kelby = crewId(s, KELBY);
    const used = take(s, KELBY);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [kelby], instead: 'stop' })]);
    const done = pressAll(used);
    expect(zoneOf(done, kelby)).not.toBe('discard');
    expect(stoppedOf(done, kelby)).toBe(true);
  });

  it('is not offered with a card in hand, by a dilemma that costs 2, or for another personnel', () => {
    expect(offerOf(at3([COMMON, rowNamed(KELBY)], [EARTH]), KELBY)).toBeUndefined();
    expect(offerOf(withDilemmaCost(emptied(deal(kills.models[0], [COMMON, rowNamed(KELBY)]), []), 2), KELBY)).toBeUndefined();
    expect(offerOf(at3([rowNamed(KELBY), COMMON]), KELBY)).toBeUndefined();
  });
});

describe('Ling Herculean Adjutant (#2851)', () => {
  it.each([
    ['killed', kills],
    ['captured', brigs],
  ])('stops her to prevent the [NA] Genetically Enhanced personnel being %s', (_, list) => {
    const s = deal(list.models[0], [rowNamed(LING), AUGMENT]);
    const [subject, ling] = [crewId(s, AUGMENT.originalName), crewId(s, LING)];
    const used = take(s, LING);
    expect(stoppedOf(used, ling)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ ids: [subject] })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(done.table.botBrig.map((c) => c.id)).not.toContain(subject);
  });

  it('is not offered for a non-[NA] or a non-Genetically Enhanced personnel, or for her own kill', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(LING), FED_AUGMENT]), LING)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [rowNamed(LING), { ...COMMON, affiliation: 'Non-Aligned' }]), LING)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [AUGMENT, rowNamed(LING)]), LING)).toBeUndefined();
  });
});

describe('Odo Vigilant Staffer (#2851)', () => {
  it("returns him to his owner's hand to prevent the kill of the [Pa] personnel", () => {
    const s = deal(kills.models[0], [rowNamed(VIGILANT), PAST]);
    const [subject, odo] = [crewId(s, PAST.originalName), crewId(s, VIGILANT)];
    const used = take(s, VIGILANT);
    expect(zoneOf(used, odo)).toBe('hand');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    const done = pressAll(used);
    expect(zoneOf(done, subject)).not.toBe('discard');
    expect(stoppedOf(done, subject)).toBe(false);
  });

  it('is not offered for a non-[Pa] personnel, or with him elsewhere', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(VIGILANT), COMMON]), VIGILANT)).toBeUndefined();
    expect(offerOf(elsewhere(deal(kills.models[0], [rowNamed(VIGILANT), PAST]), VIGILANT), VIGILANT)).toBeUndefined();
  });
});

describe('Odo Wayward Link (#2851)', () => {
  it('stops him and the Bajoran to prevent the kill', () => {
    const s = deal(kills.models[0], [rowNamed(WAYWARD), BAJORAN]);
    const [subject, odo] = [crewId(s, BAJORAN.originalName), crewId(s, WAYWARD)];
    const used = take(s, WAYWARD);
    expect(stoppedOf(used, odo)).toBe(true);
    expect(stoppedOf(used, subject)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    expect(zoneOf(pressAll(used), subject)).not.toBe('discard');
  });

  it('is not offered for a non-Bajoran, for one who cannot be stopped, or with him stopped', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(WAYWARD), COMMON]), WAYWARD)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [rowNamed(WAYWARD), { ...LORE, species: 'Bajoran' }]), WAYWARD)).toBeUndefined();
    const s = deal(kills.models[0], [rowNamed(WAYWARD), BAJORAN]);
    expect(offerOf(withStopped(s, crewId(s, WAYWARD)), WAYWARD)).toBeUndefined();
  });
});

describe('Vash Duplicitous Damsel (#2851)', () => {
  // A cost that loses points is not offered at a score of 0 (`orders.ts`).
  const scored = (model: unknown, crew: object[]): GameState => {
    const s = deal(model, crew);
    return { ...s, table: { ...s.table, score: 10 } };
  };

  it.each([
    ['killed', kills],
    ['captured', brigs],
  ])('loses 5 points to prevent her being %s while Jean-Luc Picard is present', (_, list) => {
    const s = scored(list.models[0], [PICARD_TITLED, rowNamed(VASH)]);
    const vash = crewId(s, VASH);
    const used = take(s, VASH);
    expect(used.table.score).toBe(s.table.score - 5);
    expect(prevented(used)).toEqual([expect.objectContaining({ ids: [vash] })]);
    const done = pressAll(used);
    expect(zoneOf(done, vash)).not.toBe('discard');
    expect(done.table.botBrig.map((c) => c.id)).not.toContain(vash);
  });

  it('is not offered with no Jean-Luc Picard present, or for another personnel', () => {
    expect(offerOf(scored(kills.models[0], [COMMON, rowNamed(VASH)]), VASH)).toBeUndefined();
    expect(offerOf(scored(kills.models[0], [rowNamed(VASH), PICARD_TITLED]), VASH)).toBeUndefined();
    const s = scored(kills.models[0], [PICARD_TITLED, rowNamed(VASH)]);
    expect(offerOf(elsewhere(s, PICARD_TITLED.originalName), VASH)).toBeUndefined();
  });
});
