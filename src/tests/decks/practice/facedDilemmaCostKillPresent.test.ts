// Issue #3023 (12b-1-1 of #2979): two "While this personnel is facing a dilemma, you may …" actions of a personnel, offered
// at the moments of the facing (Execute Orders › Facing Dilemmas, p. 11), each with a cost the engine did not have.
//
// Naomi Wildman Astrometrics Officer (18V027): "While this personnel is facing a dilemma, you may destroy your Temporal
// event that has a cost greater than or equal to the cost of that dilemma to make each random selection made by that
// dilemma your choice instead. This effect lasts until the end of the mission attempt."
//
// John Frederick Paxton Man of His Word (48V021): "While this personnel is facing a dilemma that requires a skill, if you
// do not command a [SF] Officer personnel, you may kill your [SF] Dissident personnel present to replace all levels of
// that skill with 2 Geology."
//
// Glossary › stopped, pp. 19-20: "When your card is stopped, you do not "lose command" of that card. However, you cannot
// use stopped cards to satisfy a command requirement."
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { costPayable } from '../../../app/decks/practice/orders';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import { attemptingCards, findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { BOT_RESPONSES_CREW, PRACTICE_BOT_RESPONSES_TSV, SECURITY_DRILLS_TITLE } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const NAOMI = 'Naomi Wildman Astrometrics Officer';
const PAXTON = 'John Frederick Paxton Man of His Word'; // [SF] Dissident
const JOSIAH = 'Josiah Clarke'; // [SF] Dissident, no Officer
const MERCER = 'Mercer'; // [SF] Dissident
const TPOL = "T'Pol Austere Commander"; // [SF] Officer
const SUBJECT = 'Temporal Test Subject'; // a Temporal event of cost 0
const CHANGED = 'Changed History'; // a Temporal event of cost 1, Command Decisions' cost
const INCURSION = 'Temporal Incursion'; // a Temporal event of cost 3

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-responses` (Command Decisions, cost 1, "Leadership | Officer", revealed at Bilana System, Relam in the
// crew), with the cards of a test at the end of the crew and the core.
const deal = (cards: { crew: string[]; core?: string[]; away?: string[] }): GameState => {
  const rows = extractDrawDeck(deckFromTsv(PRACTICE_BOT_RESPONSES_TSV, cardData));
  const crew = rows.filter((r: any) => BOT_RESPONSES_CREW.includes(r.originalName));
  const core = rows.filter((r: any) => r.originalName === SECURITY_DRILLS_TITLE);
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r));
  const { table } = dealRevealFixtureWithDeck('bot-responses', true, {
    crew: [...crew, ...rowsOf(...cards.crew)],
    core: [...core, ...(cards.core ? rowsOf(...cards.core) : [])],
    hand,
  });
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
// Each action as the page dispatches it: through `withShuffleOrders`, which rolls before the reducer.
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const chipOf = (s: GameState, title: string) => {
  let game = s;
  const dispatch = jest.fn((action: GameAction) => {
    game = gameReducer(game, withShuffleOrders(game.table, action, game.log));
  });
  const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
  const chip = view.result.current.facingAbilities.find((a) => a.name.startsWith(title));
  return { chip, view, dispatch, game: () => game };
};

// Relam is chosen, his prevent of the stop is paid with an event of the hand, and the "if you cannot" random kill keeps
// `victim` (#2085): a kill about to happen to that personnel.
const killPending = (s: GameState, victim: string): GameState => {
  const relam = named(crewOf(s), 'Relam').id;
  const chosen = gameReducer(s, botResolveStepOf(s, [relam])!.press);
  const offer = triggerWindowOf(chosen)!.offers.find((o) => o.name === 'Relam')!;
  const cost = chosen.table.hand.find((c) => c.card?.type === 'event')!.id;
  const action = withShuffleOrders(chosen.table, { type: 'useTrigger', target: offer.target, ids: [cost] }, chosen.log);
  if (action.type !== 'useTrigger') throw new Error('not a trigger use');
  const kept = gameReducer(chosen, { ...action, picks: [[victim]] });
  expect(kept.table.attempt?.revealSnapshot?.picks).toEqual([[victim]]);
  return kept;
};

describe('the rows (#3023)', () => {
  it('quote their clauses: a destroy of a Temporal event of the cost of the dilemma, and a kill of a Dissident present', () => {
    const naomi = rowOf(NAOMI);
    expect(gametextOf(NAOMI)).toBe(naomi.text.toLowerCase());
    expect(naomi).toMatchObject({
      window: 'facingDilemma',
      cost: [
        { kind: 'destroy', of: { kind: 'commanded', test: [{ types: ['event'], keywords: ['temporal'] }], costAtLeastFacedDilemma: true } },
      ],
      steps: [{ kind: 'changeSelection', to: 'randomIsPlayerChoice' }],
    });
    const paxton = rowOf(PAXTON);
    expect(gametextOf(PAXTON)).toBe(paxton.text.toLowerCase());
    expect(paxton).toMatchObject({
      window: 'facingDilemma',
      facedDilemma: { requiresSkill: true },
      cost: [
        {
          kind: 'kill',
          of: {
            kind: 'yourPersonnel',
            test: [{ types: ['personnel'], affiliations: ['starfleet'], keywords: ['dissident'] }],
            present: true,
          },
        },
      ],
      steps: [{ kind: 'replace', of: { kind: 'dilemmaRequirementSkill' }, with: { skill: 'Geology', level: 2 } }],
    });
    for (const row of [naomi, paxton]) {
      expect(row.source).toBeUndefined();
      expect(row.limit).toBeUndefined();
      expect(attemptAbilityRowValid(row)).toBe(true);
    }
  });
});

describe('Naomi Wildman Astrometrics Officer (#3023)', () => {
  const s = deal({ crew: [NAOMI], core: [SUBJECT, CHANGED, INCURSION] });
  const naomi = named(crewOf(s), NAOMI).id;
  const subject = named(s.table.core, SUBJECT).id;
  const changed = named(s.table.core, CHANGED).id;
  const incursion = named(s.table.core, INCURSION).id;
  const use = (g: GameState, ids: string[]) => {
    const [offer] = offersOf(g, NAOMI);
    return run(g, { type: 'useAttemptAbility', id: naomi, index: 0, targetId: offer.targetId, ids });
  };

  it('is offered with a Temporal event of a cost at least the dilemma’s, and not with only a cheaper one', () => {
    expect(offersOf(s, NAOMI)).toHaveLength(1);
    const cheap = { ...s, table: { ...s.table, core: s.table.core.filter((c) => c.id !== changed && c.id !== incursion) } };
    expect(offersOf(cheap, NAOMI)).toEqual([]);
    expect(costPayable(cheap.table, rowOf(NAOMI).cost!, naomi, { handPicks: true })).toBe(false);
  });

  it('refuses a pick of a cheaper Temporal event, and takes one of the same cost or more', () => {
    expect(use(s, [subject])).toBe(s);
    for (const id of [changed, incursion]) {
      const used = use(s, [id]);
      expect(used).not.toBe(s);
      expect(findInstanceAnywhere(used.table, id)?.zone).toBe('discard');
      expect(used.table.attempt!.timed).toEqual([
        expect.objectContaining({ targetId: used.table.dilemmaStack[0].id, selection: 'randomIsPlayerChoice' }),
      ]);
      // Until the end of the mission attempt: not keyed to the end of the dilemma.
      expect(used.table.attempt!.timed![0].untilDilemma).toBeUndefined();
      expect(logEntryText(used.log.at(-1)!)).toMatch(/^Naomi Wildman Astrometrics Officer: .*random selection.*Command Decisions/);
      expect(run(used, { type: 'undo' }).table).toEqual(s.table);
    }
  });

  it('her chip asks for the event and offers only those of the cost of the dilemma or more', () => {
    const { chip, view, dispatch, game } = chipOf(s, NAOMI);
    expect(chip?.picks).toHaveLength(1);
    act(() => chip!.picks[0].onPick());
    expect(dispatch).not.toHaveBeenCalled();
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.cards.map((c) => c.id).sort()).toEqual([changed, incursion].sort());
    act(() => cost.onPay([changed]));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(game().log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(findInstanceAnywhere(game().table, changed)?.zone).toBe('discard');
  });
});

describe('John Frederick Paxton Man of His Word (#3023)', () => {
  const s = deal({ crew: [PAXTON, JOSIAH] });
  const paxton = named(crewOf(s), PAXTON).id;
  const josiah = named(crewOf(s), JOSIAH).id;
  const use = (g: GameState, ids: string[], requirementSkill = 'Leadership') => {
    const [offer] = offersOf(g, PAXTON);
    return run(g, { type: 'useAttemptAbility', id: paxton, index: 0, targetId: offer.targetId, ids, requirementSkill });
  };

  it('is offered with no unstopped [SF] Officer commanded, and not with one; a stopped one does not count', () => {
    expect(offersOf(s, PAXTON)).toHaveLength(1);
    const officer = deal({ crew: [PAXTON, JOSIAH, TPOL] });
    expect(offersOf(officer, PAXTON)).toEqual([]);
    const tpol = named(crewOf(officer), TPOL).id;
    const stopped = run(officer, { type: 'setStopped', ids: [tpol], stopped: true });
    expect(offersOf(stopped, PAXTON)).toHaveLength(1);
  });

  it('kills only a [SF] Dissident present: not one at another mission', () => {
    const kill = rowOf(PAXTON).cost!;
    const { chip, view } = chipOf(s, PAXTON);
    act(() => chip!.picks.find((p) => p.text === 'Replace Leadership with 2 Geology')!.onPick());
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.cards.map((c) => c.id).sort()).toEqual([paxton, josiah].sort());
    // Mercer is a [SF] Dissident at Moab IV, not present.
    const elsewhere = JSON.parse(JSON.stringify(s)) as GameState;
    const [mercer] = rowsOf(MERCER);
    elsewhere.table.missions[0].awayTeam.push({ id: 'mercer', card: mercer } as CardInstance);
    expect(use(elsewhere, ['mercer'])).toBe(elsewhere);
    expect(costPayable(elsewhere.table, kill, paxton, { handPicks: true, group: crewOf(elsewhere) })).toBe(true);
    const alone = { ...s, table: JSON.parse(JSON.stringify(s.table)) };
    const crew = alone.table.missions[2].ships[0].crew!;
    alone.table.missions[2].ships[0].crew = crew.filter((c: CardInstance) => c.id !== josiah && c.id !== paxton);
    alone.table.missions[0].awayTeam.push({ id: 'mercer', card: mercer } as CardInstance);
    expect(costPayable(alone.table, kill, paxton, { handPicks: true, group: crewOf(alone) })).toBe(false);
  });

  it('does not kill a stopped Dissident', () => {
    // "You cannot use another card's text to affect one of your stopped personnel or ships." (Glossary › stopped, p. 20)
    const stopped = run(s, { type: 'setStopped', ids: [josiah], stopped: true });
    expect(offersOf(stopped, PAXTON)).toHaveLength(1);
    expect(use(stopped, [josiah])).toBe(stopped);
    expect(findInstanceAnywhere(use(stopped, [paxton]).table, paxton)?.zone).toBe('discard');
  });

  it('kills the Dissident and replaces the skill with 2 Geology; the Resolve no longer names him', () => {
    const used = use(s, [josiah]);
    expect(used).not.toBe(s);
    expect(findInstanceAnywhere(used.table, josiah)?.zone).toBe('discard');
    expect(logEntryText(used.log.at(-1)!)).toMatch(/John Frederick Paxton Man of His Word: .*Geology/);
    const resolve = botResolveOf(used.table);
    expect(JSON.stringify(resolve)).not.toContain(JOSIAH);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it('kills the Dissident the kept random kill selected: the Resolve kills no one else', () => {
    // The random selection was made before the use, so the dilemma's kill finds him killed already.
    const kept = killPending(s, josiah);
    const used = use(kept, [josiah]);
    expect(used).not.toBe(kept);
    expect(findInstanceAnywhere(used.table, josiah)?.zone).toBe('discard');
    expect(botResolveOf(used.table)).toMatchObject({ resolvable: true, preview: 'Kills 1; 1 of 1 already killed' });
    let done = used;
    for (let i = 0; i < 6 && !done.table.attempt?.revealSnapshot?.resolved; i++) done = gameReducer(done, botResolveStepOf(done)!.press);
    expect(done.table.discard.filter((c) => c.card?.type === 'personnel').map((c) => c.id)).toEqual([josiah]);
  });

  it('may kill himself, and the replace still happens; the choice of the Resolve no longer offers him', () => {
    const candidates = (g: GameState) => {
      const r = botResolveOf(g.table);
      return (r.resolvable && r.pending && r.candidates) || [];
    };
    // He has Leadership, so Command Decisions' "who has Leadership or Officer" may choose him.
    expect(candidates(s)).toContain(paxton);
    const used = use(s, [paxton], 'Officer');
    expect(used).not.toBe(s);
    expect(findInstanceAnywhere(used.table, paxton)?.zone).toBe('discard');
    expect(logEntryText(used.log.at(-1)!)).toMatch(/: killed John Frederick Paxton Man of His Word, replaced Officer .* with 2 Geology/);
    expect(candidates(used)).not.toContain(paxton);
    expect(candidates(used).length).toBeGreaterThan(0);
    expect(JSON.stringify(botResolveOf(used.table))).not.toContain(PAXTON);
  });

  it('is not offered on a dilemma that requires no skill', () => {
    const noSkill = JSON.parse(JSON.stringify(s)) as GameState;
    noSkill.table.dilemmaStack[0].card!.requirements = '';
    noSkill.table.dilemmaStack[0].card!.gametext = 'no requirement.';
    expect(offersOf(noSkill, PAXTON)).toEqual([]);
  });
});
