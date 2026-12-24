// Issue #2865 (part 2 of #2805, batch 4c of #2763): three responses to a dilemma's pending action, each with a piece of
// the engine of its own.
//
// Doctor Chaotica Ruler of the Cosmos: "When this personnel is about to be killed, you may place a card from one of your
// Holoprogram events in its owner's discard pile to stop him instead."
//
// Alice 471: "When this personnel is about to be stopped by a dilemma, you may reveal three Androids from hand. If you do
// not, kill this personnel."
// Lursa Romulan Conspirator: "When your other [Rom] personnel present is about to be stopped by a dilemma, this personnel
// may gain one of his or her skills until the end of that mission attempt. You may do this only once each turn."
//
// "Only the word "prevent" will prevent a dilemma effect from occurring in the first place" (Rulebook v4, Glossary ›
// instead, p. 17).
//
// The dilemma is an invented model under a real title, as `aboutToKillPlacedInstead.test.ts` puts one.
import { act, renderHook } from '@testing-library/react';
import { skillsNowOf } from '../../../app/decks/practice/attemptAbilities';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameLogText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { triggerUseNeedsPick, triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const CHAOTICA = 'Doctor Chaotica Ruler of the Cosmos';
const HOLOPROGRAM = 'Photons Be Free';

// "Kill the last personnel." or "Stop the last personnel."
const TITLE = 'Emergency Surgery';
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
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row.
const COMMON = { ...rowNamed('Anneli'), name: 'invented common', title: 'invented common', originalName: 'Invented Common' };

// The revealed dilemma with `group` at the end of the crew at Bilana System, the last of them its subject, the fixture's
// other personnel moved to Moab IV; `core` at the end of the core.
const deal = (model: unknown, group: object[], core: object[] = []): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck({ title: TITLE, collectorsInfo: '67V005' }, true, { crew: group, core });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(group.map((c) => (c as { originalName: string }).originalName));
  const moved = groupOf(table)
    .filter((c) => !ours.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  return { ...initialGameState(moved), log: [flip] };
};
const groupOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idIn = (s: GameState, name: string) => groupOf(s.table).find((c) => c.card?.originalName === name)!.id;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const where = (s: GameState, id: string) => findInstanceAnywhere(s.table, id);
const stoppedOf = (s: GameState, id: string) => !!where(s, id)?.instance.stopped;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;

describe('Doctor Chaotica Ruler of the Cosmos (#2865)', () => {
  const TEXT =
    "When this personnel is about to be killed, you may place a card from one of your Holoprogram events in its owner's discard pile to stop him instead.";
  // The first card of the hand placed on the Holoprogram event of the core.
  const withCardOnEvent = (s: GameState): { game: GameState; placed: string } => {
    const event = s.table.core.find((c) => c.card?.originalName === HOLOPROGRAM)!;
    const placed = s.table.hand[0].id;
    return { game: { ...s, table: tableReducer(s.table, { type: 'move', id: placed, to: { zone: 'on', targetId: event.id } }) }, placed };
  };

  it('is an optional prevent of his own pending kill, stopped instead, whose cost places a card of a Holoprogram event', () => {
    const ability = cardDefinitionOf(CHAOTICA)!.abilities.find((a) => a.clause === TEXT)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(CHAOTICA).find((r) => r.text === TEXT)).toMatchObject({
      source: 'self',
      may: true,
      instead: 'stop',
      event: { kind: 'aboutTo', byDilemma: true, self: true },
      useCost: [{ kind: 'place', of: { kind: 'onYourEvents' }, to: { kind: 'discardPile' } }],
    });
  });

  it('places the card in the discard pile and stops him instead of the kill', () => {
    const { game: s, placed } = withCardOnEvent(deal(kills.models[0], [COMMON, rowNamed(CHAOTICA)], [rowNamed(HOLOPROGRAM)]));
    const chaotica = idIn(s, CHAOTICA);
    const offer = offerOf(s, CHAOTICA)!;
    // With no card picked, or one that is not on the event, the use is refused.
    expect(dispatch(s, { type: 'useTrigger', target: offer.target })).toBe(s);
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, ids: [s.table.hand[1].id] })).toBe(s);
    const used = dispatch(s, { type: 'useTrigger', target: offer.target, ids: [placed] });
    expect(where(used, placed)?.zone).toBe('discard');
    expect(stoppedOf(used, chaotica)).toBe(true);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [chaotica], instead: 'stop' })]);
    expect(gameLogText(used.log)).toMatch(/placed .+ in the discard pile/);
    const done = pressAll(used);
    expect(where(done, chaotica)?.zone).toEqual({ zone: 'crew', shipId: done.table.missions[2].ships[0].id });
  });

  it('asks for the card in the panel of the use', () => {
    const { game: s, placed } = withCardOnEvent(deal(kills.models[0], [COMMON, rowNamed(CHAOTICA)], [rowNamed(HOLOPROGRAM)]));
    const offer = offerOf(s, CHAOTICA)!;
    expect(triggerUseNeedsPick(offer, s.table)).toBe(true);
    const onUse = jest.fn();
    const step = triggerUseStepOf(offer, s.table, { target: offer.target }, jest.fn(), onUse)!;
    expect(step).toMatchObject({ action: 'Place', count: 1 });
    expect(step.cards.map((c) => c.id)).toEqual([placed]);
    step.onPay([placed]);
    expect(onUse).toHaveBeenCalledWith({ type: 'useTrigger', target: offer.target, ids: [placed] });
  });

  it('is not offered with no card on a Holoprogram event, for another personnel, or on a stop', () => {
    expect(offerOf(deal(kills.models[0], [COMMON, rowNamed(CHAOTICA)], [rowNamed(HOLOPROGRAM)]), CHAOTICA)).toBeUndefined();
    expect(
      offerOf(withCardOnEvent(deal(kills.models[0], [rowNamed(CHAOTICA), COMMON], [rowNamed(HOLOPROGRAM)])).game, CHAOTICA),
    ).toBeUndefined();
    expect(
      offerOf(withCardOnEvent(deal(stops.models[0], [COMMON, rowNamed(CHAOTICA)], [rowNamed(HOLOPROGRAM)])).game, CHAOTICA),
    ).toBeUndefined();
  });
});

// The panel of the trigger in progress, as the page draws it.
const panelOf = (game: GameState) => {
  const send = jest.fn();
  const { result } = renderHook(() =>
    useEffectStages({
      table: game.table,
      game,
      data: [],
      dispatch: send,
      nameCardOptionsOf: () => ({ what: '', titles: [] }),
      setOpenHand: jest.fn(),
    }),
  );
  return { send, result };
};

describe('Alice 471 (#2865)', () => {
  const ALICE = 'Alice 471';
  const TEXT =
    'When this personnel is about to be stopped by a dilemma, you may reveal three Androids from hand. If you do not, kill this personnel.';
  const android = { ...rowNamed(ALICE), name: 'invented android', title: 'invented android', originalName: 'Invented Android' };
  // The hand is `androids` invented Androids after the fixture's own cards.
  const withAndroids = (s: GameState, androids: number): { game: GameState; ids: string[] } => {
    const added = Array.from({ length: androids }, (_, i) => ({ ...s.table.hand[0], id: `android-${i}`, card: android }));
    return { game: { ...s, table: { ...s.table, hand: [...s.table.hand, ...added] as CardInstance[] } }, ids: added.map((c) => c.id) };
  };
  const taken = (androids: number, group: object[] = [COMMON, rowNamed(ALICE)]) => {
    const { game, ids } = withAndroids(deal(stops.models[0], group), androids);
    const used = dispatch(game, { type: 'useTrigger', target: offerOf(game, ALICE)!.target });
    return { game, ids, used, alice: idIn(game, ALICE) };
  };

  it('is a mandatory response to her own pending stop, not a prevent, with one option for each clause', () => {
    const ability = cardDefinitionOf(ALICE)!.abilities.find((a) => a.clause === TEXT)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' } });
    expect((ability as { response?: string }).response).not.toBe('prevent');
    expect(triggerRowsOf(ALICE).find((r) => r.text === TEXT)).toMatchObject({ may: false, event: { kind: 'aboutTo', self: true } });
  });

  it('reveals three Androids of the hand, and the stop then happens', () => {
    const { used, ids, alice } = taken(3);
    const refused = [ids.slice(0, 2), [ids[0], ids[1], used.table.hand[0].id], undefined];
    for (const pick of refused) expect(dispatch(used, { type: 'effectStep', option: 0, ...(pick ? { ids: pick } : {}) })).toBe(used);
    const revealed = dispatch(used, { type: 'effectStep', option: 0, ids });
    expect(ids.every((id) => where(revealed, id)?.zone === 'hand')).toBe(true);
    expect(gameLogText(revealed.log)).toMatch(/revealed .*Invented Android.* from the hand/i);
    expect(stoppedOf(revealed, alice)).toBe(false);
    const done = pressAll(revealed);
    expect(stoppedOf(done, alice)).toBe(true);
    expect(where(done, alice)?.zone).not.toBe('discard');
  });

  it('kills her when the player does not reveal, and the dilemma goes on', () => {
    const { used, alice } = taken(3);
    const killed = dispatch(used, { type: 'effectStep', option: 1 });
    expect(where(killed, alice)?.zone).toBe('discard');
    expect(gameLogText(killed.log)).toMatch(/killed Alice 471/);
    const done = pressAll(killed);
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(where(done, alice)?.zone).toBe('discard');
  });

  it('offers only the kill with fewer than three Androids in the hand', () => {
    const { used, alice } = taken(2);
    const { result, send } = panelOf(used);
    const step = () => result.current.triggerStep as Extract<typeof result.current.triggerStep, { step: 'orderCost' }>;
    expect(step().options!.map((o) => o.text)).toEqual(['kill this personnel']);
    act(() => step().onPay([]));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'effectStep', option: 1 }));
    expect(where(dispatch(used, { type: 'effectStep', option: 1 }), alice)?.zone).toBe('discard');
  });

  it('shows the reveal and its three cards first, and the kill as a confirm', () => {
    const { used, ids } = taken(3);
    const { result, send } = panelOf(used);
    const step = () => result.current.triggerStep as Extract<typeof result.current.triggerStep, { step: 'orderCost' }>;
    expect(step()).toMatchObject({ count: 3, action: 'Reveal', task: 'Choose one, and reveal three Androids from your hand' });
    expect(step().cards.map((c) => c.id)).toEqual(ids);
    act(() => step().options![1].onChoose());
    expect(step()).toMatchObject({ task: 'Choose one', noPick: true, cards: [] });
    act(() => step().onPay([]));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ option: 1 }));
  });

  it('is not offered on a kill, or on the stop of another personnel', () => {
    expect(offerOf(deal(kills.models[0], [COMMON, rowNamed(ALICE)]), ALICE)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [rowNamed(ALICE), COMMON]), ALICE)).toBeUndefined();
  });
});

describe('Lursa Romulan Conspirator (#2865)', () => {
  const LURSA = 'Lursa Romulan Conspirator';
  const ROM = { ...COMMON, affiliation: 'Romulan', skills: 'Astrometrics 2 Honor' };
  const both = dilemmaList();
  both.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
    s.stop(s.unstopped().slice(-2));
  });
  const take = (s: GameState, name = ROM.originalName) => {
    const offer = offerOf(s, LURSA)!;
    return dispatch(s, { type: 'useTrigger', target: offer.target, subject: idIn(s, name) });
  };

  it('is an optional response, once each turn, not a prevent', () => {
    const row = triggerRowsOf(LURSA)[0];
    expect(row).toMatchObject({ source: 'table', may: true, event: { kind: 'aboutTo', byDilemma: true } });
    expect(cardDefinitionOf(LURSA)!.abilities[0]).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' } });
  });

  it('gains the picked skill of the personnel for the attempt, whose stop then happens', () => {
    const s = deal(stops.models[0], [rowNamed(LURSA), ROM]);
    const lursa = idIn(s, LURSA);
    const rom = idIn(s, ROM.originalName);
    const used = take(s);
    expect(skillsNowOf(used.table, rom)).toEqual(['Astrometrics', 'Honor']);
    expect(dispatch(used, { type: 'effectStep' })).toBe(used);
    expect(dispatch(used, { type: 'effectStep', skill: 'Medical' })).toBe(used);
    const gained = dispatch(used, { type: 'effectStep', skill: 'Honor' });
    expect(gained.table.attempt!.timed).toEqual([expect.objectContaining({ targetId: lursa, sourceId: lursa, skills: ['Honor'] })]);
    expect(gained.table.turnTimed ?? []).toEqual([]);
    expect(skillsNowOf(gained.table, lursa)).toContain('Honor');
    expect(gameLogText(gained.log)).toMatch(/made Lursa.* gain Honor from Invented Common/i);
    // Once each turn.
    expect(offerOf(gained, LURSA)).toBeUndefined();
    const done = pressAll(gained);
    expect(stoppedOf(done, rom)).toBe(true);
    expect(stoppedOf(done, lursa)).toBe(false);
  });

  it('asks for the skill in the panel, of the named personnel', () => {
    const used = take(deal(stops.models[0], [rowNamed(LURSA), ROM]));
    const { result, send } = panelOf(used);
    const step = result.current.triggerStep as Extract<typeof result.current.triggerStep, { step: 'chooseSkill' }>;
    expect(step).toMatchObject({ step: 'chooseSkill', skills: ['Astrometrics', 'Honor'] });
    expect(step.card?.card?.originalName).toBe(ROM.originalName);
    act(() => step.onChoose('Honor'));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'effectStep', skill: 'Honor' }));
  });

  it('gains none of a personnel with no skill', () => {
    const used = take(deal(stops.models[0], [rowNamed(LURSA), { ...ROM, skills: '' }]));
    const { result } = panelOf(used);
    expect(result.current.triggerStep).toMatchObject({ step: 'orderCost', noPick: true });
    const done = dispatch(used, { type: 'effectStep' });
    expect(done).not.toBe(used);
    expect(done.table.attempt!.timed ?? []).toEqual([]);
  });

  it('is offered when she is about to be stopped with the other, and never names herself', () => {
    const s = deal(both.models[0], [rowNamed(LURSA), ROM]);
    const offer = offerOf(s, LURSA)!;
    expect(offer).toBeDefined();
    expect(dispatch(s, { type: 'useTrigger', target: offer.target, subject: idIn(s, LURSA) })).toBe(s);
    expect(take(s)).not.toBe(s);
  });

  it('is not offered on her own stop, on a kill, or for a personnel that is not [Rom]', () => {
    expect(offerOf(deal(stops.models[0], [ROM, rowNamed(LURSA)]), LURSA)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [rowNamed(LURSA), ROM]), LURSA)).toBeUndefined();
    expect(offerOf(deal(stops.models[0], [rowNamed(LURSA), { ...ROM, affiliation: 'Klingon' }]), LURSA)).toBeUndefined();
  });
});
