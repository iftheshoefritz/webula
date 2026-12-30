// Issue #2085: two "While this personnel is facing a dilemma, you may …" actions, offered on the revealed dilemma and
// between its actions, as Security Drills is (#1970, #2060). The window: Rulebook v4, Glossary › attempting missions,
// 3.h, p. 17, "While your personnel is facing a dilemma, you may …", until the dilemma "is no longer being faced"
// (Glossary › dilemmas, p. 17).
//
// Mardel Overseer (13U054): "While this personnel is facing a dilemma, you may discard a personnel from hand to add his
// or her cost to this personnel's attributes until the end of that dilemma."
//
// Borg Queen Guardian of the Hive (3R123): "While this personnel is facing a dilemma, you may replace your Drone
// present with a Drone from your discard pile. Place the Drone you replaced in their owner's discard pile. You may do
// this only once each dilemma." Glossary › replace, p. 19: "When one card replaces another, any effects that were about
// to happen to the original card are transferred to the replacement. … A dilemma selects your Drone present (and will
// later kill that Drone), then you decide to use the Borg Queen to replace that Drone. The new replacement Drone joins
// the mission attempt in progress, and is still killed as the original Drone would have been."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { triggerWindowOf } from '../../../app/decks/practice/triggers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { attributeOf } from '../../../lib/modifiers';
import {
  BOT_REPLACE_CREW,
  BOT_REPLACE_DISCARD,
  BOT_RESPONSES_CREW,
  PRACTICE_BOT_REPLACE_TSV,
  PRACTICE_BOT_RESPONSES_TSV,
  SECURITY_DRILLS_TITLE,
} from '../../../lib/practiceDeck';
import { ONCE_PER_DILEMMA } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MARDEL = 'Mardel Overseer';
const QUEEN = 'Borg Queen Guardian of the Hive';
const DRONE = 'Allocation Drone';
const SPARE = 'Acclimation Drone';
const SELVETH = 'Selveth Tal Shiar Pilot';
const CHAKOTAY = 'Chakotay First Officer';

// `?fixture=bot-responses` with the cards of #2085: Command Decisions revealed at Bilana System.
const deal = (withDiscard = true): GameState => {
  const rows = extractDrawDeck(deckFromTsv(`${PRACTICE_BOT_RESPONSES_TSV}\n${PRACTICE_BOT_REPLACE_TSV}`, cardData));
  const crew = rows.filter((r: any) => [...BOT_RESPONSES_CREW, ...BOT_REPLACE_CREW].includes(r.originalName));
  const core = rows.filter((r: any) => r.originalName === SECURITY_DRILLS_TITLE);
  const discard = rows.filter((r: any) => BOT_REPLACE_DISCARD.includes(r.originalName));
  const hand = rows.filter((r: any) => !crew.includes(r) && !core.includes(r) && !discard.includes(r));
  const { table } = dealRevealFixtureWithDeck('bot-responses', true, { crew, core, hand, ...(withDiscard ? { discard } : {}) });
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
const offersOf = (s: GameState, name: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(name));
const integrityOf = (s: GameState, id: string) => {
  const { view } = tableReadOf(s.table);
  return attributeOf(view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), 'integrity');
};
const pressAll = (g: GameState): GameState => {
  for (let i = 0; i < 10 && !g.table.attempt?.revealSnapshot?.resolved; i++) g = run(g, botResolveStepOf(g)!.press);
  return g;
};

describe('the rows (#2085)', () => {
  it('quote their game text, with their timing and limit', () => {
    const mardel = ATTEMPT_ABILITIES.find((a) => a.title === MARDEL)!;
    const queen = ATTEMPT_ABILITIES.find((a) => a.title === QUEEN)!;
    expect(cardData.find((r) => r.collectorsinfo === '13u54')?.gametext).toBe(mardel.text.toLowerCase());
    expect(cardData.find((r) => r.collectorsinfo === '3r123')?.gametext).toBe(queen.text.toLowerCase());
    expect(mardel).toMatchObject({ window: 'facingDilemma', steps: [{ kind: 'modify', target: 'self', by: 'discardedCost' }] });
    expect(mardel.limit).toBeUndefined();
    expect(queen).toMatchObject({ window: 'facingDilemma', limit: ONCE_PER_DILEMMA, steps: [{ kind: 'replace', keyword: 'Drone' }] });
    expect(attemptAbilityRowValid(mardel) && attemptAbilityRowValid(queen)).toBe(true);
  });
});

describe('Mardel Overseer (#2085)', () => {
  const s = deal();
  const mardel = named(crewOf(s), MARDEL).id;
  const selveth = named(s.table.hand, SELVETH).id;
  const chakotay = named(s.table.hand, CHAKOTAY).id;
  const use = (g: GameState, id: string) => run(g, { type: 'useAttemptAbility', id: mardel, index: 0, targetId: mardel, ids: [id] });

  it('is offered on the revealed dilemma, and not with no personnel in hand', () => {
    expect(offersOf(s, MARDEL).map((o) => o.targetId)).toEqual([mardel]);
    const noPersonnel = { ...s, table: { ...s.table, hand: s.table.hand.filter((c) => c.card?.type !== 'personnel') } };
    expect(offersOf(noPersonnel, MARDEL)).toEqual([]);
    expect(use(s, named(s.table.hand, 'Surprise Party').id)).toBe(s);
  });

  it('adds the cost of each discarded personnel, twice in one dilemma, until the end of that dilemma', () => {
    const before = integrityOf(s, mardel);
    const once = use(s, selveth);
    expect(once.table.discard.map((c) => c.id)).toContain(selveth);
    expect(integrityOf(once, mardel)).toBe(before + 3);
    expect(logEntryText(once.log.at(-1)!)).toBe(
      `Mardel Overseer: discarded ${SELVETH}, made itself attributes +3 until the end of Command Decisions`,
    );
    const twice = use(once, chakotay);
    expect(integrityOf(twice, mardel)).toBe(before + 10);
    expect(twice.table.attempt?.timed?.map((t) => [t.changes, t.untilDilemma])).toEqual([
      [{ integrity: 3, cunning: 3, strength: 3 }, s.table.dilemmaStack[0].id],
      [{ integrity: 7, cunning: 7, strength: 7 }, s.table.dilemmaStack[0].id],
    ]);
    // One undo takes back one use, its discard too.
    const undone = run(twice, { type: 'undo' });
    expect(undone.table).toEqual(once.table);
    expect(undone.table.hand.map((c) => c.id)).toContain(chakotay);

    // Command Decisions chooses Relam, and its Resolve ends the dilemma: the change ends with it.
    const relam = named(crewOf(twice), 'Relam').id;
    const done = pressAll(run(twice, botResolveStepOf(twice, [relam])!.press));
    expect(done.table.attempt?.revealSnapshot?.resolved).toBe(true);
    expect(integrityOf(done, mardel)).toBe(before);
  });
});

describe('Borg Queen Guardian of the Hive (#2085)', () => {
  const s = deal();
  const queen = named(crewOf(s), QUEEN).id;
  const drone = named(crewOf(s), DRONE).id;
  const spare = named(s.table.discard, SPARE).id;
  const replace = (g: GameState) => run(g, { type: 'useAttemptAbility', id: queen, index: 0, targetId: drone, replacementId: spare });

  it('is offered for each unstopped Drone present while the discard pile holds a Drone', () => {
    expect(offersOf(s, QUEEN).map((o) => o.targetId)).toEqual([drone]);
    expect(offersOf(deal(false), QUEEN)).toEqual([]);
    const stopped = { ...s, table: JSON.parse(JSON.stringify(s.table)) };
    findInstanceAnywhere(stopped.table, drone)!.instance.stopped = true;
    expect(offersOf(stopped, QUEEN)).toEqual([]);
    // A personnel without the keyword is not a Drone, whatever its name.
    const unkeyworded = { ...s, table: JSON.parse(JSON.stringify(s.table)) };
    findInstanceAnywhere(unkeyworded.table, drone)!.instance.card!.keywords = '';
    expect(offersOf(unkeyworded, QUEEN)).toEqual([]);
    expect(run(s, { type: 'useAttemptAbility', id: queen, index: 0, targetId: drone })).toBe(s);
    expect(run(s, { type: 'useAttemptAbility', id: queen, index: 0, targetId: drone, replacementId: drone })).toBe(s);
  });

  it('carries the pending kill to the replacement, once each dilemma, and one undo takes it back', () => {
    // Relam is chosen, his prevent of the stop leads to the "if you cannot" random kill, and the roll selects the Drone.
    const relam = named(crewOf(s), 'Relam').id;
    const chosen = run(s, botResolveStepOf(s, [relam])!.press);
    const offer = triggerWindowOf(chosen)!.offers.find((o) => o.name === 'Relam')!;
    const cost = chosen.table.hand.find((c) => c.card?.type === 'event')!.id;
    const action = withShuffleOrders(chosen.table, { type: 'useTrigger', target: offer.target, ids: [cost] }, chosen.log);
    if (action.type !== 'useTrigger') throw new Error('not a trigger use');
    const kept = run(chosen, { ...action, picks: [[drone]] });
    expect(kept.table.attempt?.revealSnapshot?.picks).toEqual([[drone]]);
    // Without the replace, the Resolve kills the Drone the roll kept. Its press declines Revised Chakotay's optional
    // offer (#3138), so the kill is an entry of its own, which records the decline.
    const pressed = pressAll(kept).log.slice(kept.log.length).map(logEntryText);
    expect(pressed.join('\n')).toMatch(/selected Allocation Drone/);
    expect(pressed.at(-1)).toMatch(/^Passed: Revised Chakotay Imposturous First Officer; .*killed Allocation Drone/);
    const prevented = kept;
    const index = crewOf(prevented).findIndex((c) => c.id === drone);
    const replaced = replace(prevented);
    expect(crewOf(replaced)[index]).toMatchObject({ id: spare });
    expect(crewOf(replaced)[index].stopped).toBeFalsy();
    expect(findInstanceAnywhere(replaced.table, drone)?.zone).toBe('discard');
    expect(replaced.table.attempt?.revealSnapshot?.picks).toEqual([[spare]]);
    expect(logEntryText(replaced.log.at(-1)!)).toMatch(/Borg Queen Guardian of the Hive: replaced Allocation Drone with Acclimation Drone/);
    // "Only once each dilemma."
    expect(offersOf(replaced, QUEEN)).toEqual([]);

    // The replacement is still killed as the original Drone would have been.
    const done = pressAll(replaced);
    expect(findInstanceAnywhere(done.table, spare)?.zone).toBe('discard');
    const replacedPressed = done.log.slice(replaced.log.length).map(logEntryText);
    expect(replacedPressed.join('\n')).toMatch(/selected Acclimation Drone/);
    expect(replacedPressed.at(-1)).toMatch(/^Passed: Revised Chakotay Imposturous First Officer; .*killed Acclimation Drone/);

    const undone = run(replaced, { type: 'undo' });
    expect(undone.table).toEqual(prevented.table);
  });
});
