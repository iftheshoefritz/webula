// Issue #2980 (12b-2 of #2817): "While this personnel is facing a dilemma, you may …" exchanges of a personnel present
// with one of the same cost, offered at the moments of the facing (Execute Orders › Facing Dilemmas, p. 11).
//
// Worf First Officer (5P030): "While this personnel is facing a dilemma, you may discard two cards from hand to exchange
// a [TNG] personnel you own present with a [TNG] personnel who has the same cost from your hand."
//
// Alyssa Ogawa Chief Medical Officer (58V026): "While this personnel is facing a dilemma, you may discard two cards from
// hand to exchange your [AU][TNG] personnel present with an [AU][TNG] personnel who has the same cost from your discard
// pile."
//
// Glossary › exchange, p. 17: "When one card is exchanged for another, any effects that were about to happen to the
// original card are transferred to the replacement. … The new personnel joins the mission attempt in progress, and is
// stopped as the original personnel would have been."
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { BOT_RESPONSES_CREW, PRACTICE_BOT_RESPONSES_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const WORF = 'Worf First Officer'; // [TNG][AU], cost 3
const OGAWA = 'Alyssa Ogawa Chief Medical Officer'; // [TNG][AU], cost 3
const TASHA = 'Tasha Yar Tactical Officer'; // [TNG][AU], cost 3
const SHELLEY = 'Shelley'; // [TNG][AU], cost 4
const ANDRO = 'Andro'; // [TNG][AU], cost 2

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-responses` (Command Decisions revealed at Bilana System, Relam in the crew), with the cards of a test at
// the end of the crew, the hand and the discard pile.
const deal = (cards: { crew: string[]; hand?: string[]; discard?: string[] }): GameState => {
  const rows = extractDrawDeck(deckFromTsv(PRACTICE_BOT_RESPONSES_TSV, cardData));
  const crew = rows.filter((r: any) => BOT_RESPONSES_CREW.includes(r.originalName));
  const core = rows.filter((r: any) => r.originalName === SECURITY_DRILLS_TITLE);
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r));
  const { table } = dealRevealFixtureWithDeck('bot-responses', true, {
    crew: [...crew, ...rowsOf(...cards.crew)],
    core,
    hand: [...hand, ...(cards.hand ? rowsOf(...cards.hand) : [])],
    ...(cards.discard ? { discard: rowsOf(...cards.discard) } : {}),
  });
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const pressAll = (g: GameState): GameState => {
  for (let i = 0; i < 10 && !g.table.attempt?.revealSnapshot?.resolved; i++) g = run(g, botResolveStepOf(g)!.press);
  return g;
};
// Relam is chosen, his prevent of the stop is paid with an event of the hand, and the "if you cannot" random kill keeps
// `victim` (#2085): a kill about to happen to that personnel.
const killPending = (s: GameState, victim: string): GameState => {
  const relam = named(crewOf(s), 'Relam').id;
  const chosen = run(s, botResolveStepOf(s, [relam])!.press);
  const offer = triggerWindowOf(chosen)!.offers.find((o) => o.name === 'Relam')!;
  const cost = chosen.table.hand.find((c) => c.card?.type === 'event')!.id;
  const action = withShuffleOrders(chosen.table, { type: 'useTrigger', target: offer.target, ids: [cost] }, chosen.log);
  if (action.type !== 'useTrigger') throw new Error('not a trigger use');
  const kept = run(chosen, { ...action, picks: [[victim]] });
  expect(kept.table.attempt?.revealSnapshot?.picks).toEqual([[victim]]);
  return kept;
};

describe('the rows (#2980)', () => {
  it('quote their clauses: an exchange of a [TNG] personnel present for one of the same cost, for two cards of the hand', () => {
    for (const [title, place, icons] of [
      [WORF, 'hand', ['[tng]']],
      [OGAWA, 'discardPile', ['[au]', '[tng]']],
    ] as const) {
      const row = rowOf(title);
      expect(gametextOf(title)).toBe(row.text.toLowerCase());
      expect(row).toMatchObject({
        window: 'facingDilemma',
        cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 2 } }],
        steps: [
          {
            kind: 'exchange',
            original: { place: { kind: 'commandedPersonnel', at: 'present' }, test: [{ types: ['personnel'], allIcons: icons }] },
            replacement: { place: { kind: place }, pick: 'player', test: [{ types: ['personnel'], allIcons: icons }] },
            filter: [{ kind: 'sameCost' }],
          },
        ],
      });
      expect(row.limit).toBeUndefined();
      expect(attemptAbilityRowValid(row)).toBe(true);
    }
  });
});

describe('Worf First Officer (#2980)', () => {
  const s = deal({ crew: [WORF, TASHA, ANDRO], hand: [OGAWA, SHELLEY] });
  const worf = named(crewOf(s), WORF).id;
  const tasha = named(crewOf(s), TASHA).id;
  const andro = named(crewOf(s), ANDRO).id;
  const ogawa = named(s.table.hand, OGAWA).id;
  const shelley = named(s.table.hand, SHELLEY).id;
  const others = s.table.hand.filter((c) => c.id !== ogawa && c.id !== shelley).map((c) => c.id);
  // The cost: the first two cards of the hand beside Ogawa and Shelley.
  const costOf = (g: GameState) =>
    g.table.hand
      .filter((c) => c.id !== ogawa && c.id !== shelley)
      .map((c) => c.id)
      .slice(0, 2);
  const use = (g: GameState, targetId = tasha, replacementId = ogawa, ids = costOf(g)) =>
    run(g, { type: 'useAttemptAbility', id: worf, index: 0, targetId, replacementId, ids });

  it('is offered for each [TNG] personnel present, himself too, with a [TNG] personnel of its cost in hand', () => {
    const targets = offersOf(s, WORF).map((o) => o.targetId);
    expect(targets).toEqual(expect.arrayContaining([worf, tasha]));
    // Andro costs 2: no [TNG] personnel of the hand costs 2.
    expect(targets).not.toContain(andro);
    // A pick of another cost (Shelley, 4) is refused.
    expect(use(s, tasha, shelley)).toBe(s);
    // No [TNG] personnel of cost 3 in hand.
    expect(offersOf({ ...s, table: { ...s.table, hand: s.table.hand.filter((c) => c.id !== ogawa) } }, WORF)).toEqual([]);
    // A personnel without [TNG] in hand is no replacement.
    const untng = JSON.parse(JSON.stringify(s));
    findInstanceAnywhere(untng.table, ogawa)!.instance.card!.icons = '[Stf][AU]';
    expect(offersOf(untng, WORF).map((o) => o.targetId)).not.toContain(tasha);
  });

  it('needs two cards of the hand beside the replacement for the cost', () => {
    // Two cards in hand, one of them the only match: the cost would discard it.
    const two = { ...s, table: { ...s.table, hand: s.table.hand.filter((c) => c.id === ogawa || c.id === shelley) } };
    expect(offersOf(two, WORF)).toEqual([]);
    const three = {
      ...s,
      table: { ...s.table, hand: s.table.hand.filter((c) => c.id === ogawa || c.id === shelley || c.id === others[0]) },
    };
    expect(offersOf(three, WORF).map((o) => o.targetId)).toContain(tasha);
    // The replacement discarded for the cost: refused.
    expect(use(s, tasha, ogawa, [ogawa, others[0]])).toBe(s);
  });

  it('discards the two cards and exchanges the two, the original to the hand; one undo takes it back', () => {
    const index = crewOf(s).findIndex((c) => c.id === tasha);
    const used = use(s);
    expect(crewOf(used)[index]).toMatchObject({ id: ogawa });
    expect(used.table.hand.map((c) => c.id)).toContain(tasha);
    expect(used.table.hand.map((c) => c.id)).not.toContain(ogawa);
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([others[0], others[1]]));
    expect(logEntryText(used.log.at(-1)!)).toMatch(/Worf First Officer: .*Tasha Yar Tactical Officer .*Alyssa Ogawa Chief Medical Officer/);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it("his chip offers the replacements of the target's cost, then asks for two cards of the cost, never the replacement", () => {
    let game = s;
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    const chip = view.result.current.facingAbilities.find((a) => a.name.startsWith(WORF))!;
    const picks = chip.picks.filter((p) => p.text.startsWith(`Exchange ${TASHA}`));
    expect(picks.map((p) => p.text)).toEqual([`Exchange ${TASHA} with ${OGAWA}`]);
    act(() => picks[0].onPick());
    expect(dispatch).not.toHaveBeenCalled();
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.count).toBe(2);
    expect(cost.cards.map((c) => c.id)).not.toContain(ogawa);
    act(() => cost.onPay(costOf(s)));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(game.table.hand.map((c) => c.id)).toContain(tasha);
  });

  it('carries the pending kill of the original to the replacement through the Resolve', () => {
    const kept = killPending(s, tasha);
    const used = use(kept);
    expect(used.table.attempt?.revealSnapshot?.picks).toEqual([[ogawa]]);
    const done = pressAll(used);
    expect(findInstanceAnywhere(done.table, ogawa)?.zone).toBe('discard');
    expect(findInstanceAnywhere(done.table, tasha)?.zone).toBe('hand');
    expect(logEntryText(done.log.at(-1)!)).toMatch(/killed Alyssa Ogawa Chief Medical Officer/);
  });
});

describe('Alyssa Ogawa Chief Medical Officer (#2980)', () => {
  const s = deal({ crew: [OGAWA, TASHA, ANDRO], discard: [WORF, SHELLEY] });
  const ogawa = named(crewOf(s), OGAWA).id;
  const tasha = named(crewOf(s), TASHA).id;
  const andro = named(crewOf(s), ANDRO).id;
  const worf = named(s.table.discard, WORF).id;
  const shelley = named(s.table.discard, SHELLEY).id;
  const [a, b] = s.table.hand.map((c) => c.id);
  const use = (g: GameState, targetId = tasha, replacementId = worf) =>
    run(g, { type: 'useAttemptAbility', id: ogawa, index: 0, targetId, replacementId, ids: g.table.hand.map((c) => c.id).slice(0, 2) });

  it('is offered for each [AU][TNG] personnel present with an [AU][TNG] personnel of its cost in the discard pile', () => {
    const targets = offersOf(s, OGAWA).map((o) => o.targetId);
    expect(targets).toEqual(expect.arrayContaining([ogawa, tasha]));
    expect(targets).not.toContain(andro);
    expect(use(s, tasha, shelley)).toBe(s);
    // Worf without [AU]: no replacement of cost 3.
    const unau = JSON.parse(JSON.stringify(s));
    findInstanceAnywhere(unau.table, worf)!.instance.card!.icons = '[Cmd][TNG]';
    expect(offersOf(unau, OGAWA)).toEqual([]);
    // A personnel removed from the game is never offered.
    const removed = JSON.parse(JSON.stringify(s));
    findInstanceAnywhere(removed.table, worf)!.instance.removedFromGame = true;
    expect(offersOf(removed, OGAWA)).toEqual([]);
  });

  it('exchanges the two, the original to the discard pile, and carries the pending kill to the replacement', () => {
    const index = crewOf(s).findIndex((c) => c.id === tasha);
    const used = use(s);
    expect(crewOf(used)[index]).toMatchObject({ id: worf });
    expect(crewOf(used)[index].stopped).toBeFalsy();
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([tasha, a, b]));
    expect(used.table.discard.map((c) => c.id)).not.toContain(worf);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);

    const done = pressAll(use(killPending(s, tasha)));
    expect(findInstanceAnywhere(done.table, worf)?.zone).toBe('discard');
    expect(logEntryText(done.log.at(-1)!)).toMatch(/killed Worf First Officer/);
  });
});
