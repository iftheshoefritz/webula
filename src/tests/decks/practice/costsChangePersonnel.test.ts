// Issue #2963 (batch 9a-2 of #2795, of #2768): three personnel whose own ability changes them in an attempt, each with
// another cost. "While this personnel is attempting a mission" is the whole attempt, `attempting` (Glossary ›
// attempting missions, p. 16); "While this personnel is facing a dilemma" is `facingDilemma`, offered at the moments of
// the facing (3.h, p. 17). The cost is what comes before "to" (Glossary › actions, p. 15).
//
// Michael Eddington Loyal Leader (7C068): "While this personnel is attempting a mission, you may make him attributes +3
// and gain Honor and Leadership until the end of this mission attempt. If you do, he is killed at the end of this turn.
// You may do this only once each turn."
//
// Goval Follower of the One (4U159): "While this personnel is attempting a mission, you may discard an equipment or
// event card from hand to make him attributes +2 until end of this mission attempt."
//
// Dukat Anjohl Tennan (4R102): "While this personnel is facing a dilemma, you may remove an Anthropology or Leadership
// personnel in your discard pile from the game to make this personnel attributes +1 until the end of this mission
// attempt."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { attemptAbilitiesOf, facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, killsAtEndOfTurn } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf, timedSkillsOf } from '../../../lib/modifiers';
import { triggerRowsOf } from '../../../lib/triggers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const EDDINGTON = 'Michael Eddington Loyal Leader';
const GOVAL = 'Goval Follower of the One';
const DUKAT = 'Dukat Anjohl Tennan';
const EQUIPMENT = 'Bajoran Phaser Pistol';
const EVENT = 'Martial Law';
const INTERRUPT = 'Alternate Identity';
const ANTHROPOLOGY = 'Odo Curzon Odo';
const LEADERSHIP = 'Kira Nerys Starfleet Emissary';
const NEITHER = 'Annexation Drone';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, a space mission) with the cards of a test: `crew`
// at the end of the attempting crew, `hand` at the end of the hand and `discard` in the discard pile.
const deal = (cards: { crew?: string[]; hand?: string[]; discard?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.discard ? { discard: rowsOf(...cards.discard) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState, name: string) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], name);
};
const offersOf = (s: GameState, title: string) => attemptAbilitiesOf(s).filter((o) => o.name.startsWith(title));
const facingOffersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const strength = (s: GameState, id: string) =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), 'strength');
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const resolve = (s: GameState): GameState => {
  const r = botResolveOf(s.table);
  if (!r.resolvable) throw new Error('not resolvable');
  const action: TableAction = {
    type: 'resolveDilemma',
    dilemmaId: s.table.dilemmaStack[0].id,
    dilemma: "Bynars' Password",
    changes: r.changes,
    notes: r.notes,
    ...(r.move ? { move: r.move } : {}),
  };
  return run(s, action);
};
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;

describe('the rows (#2963)', () => {
  it.each([EDDINGTON, GOVAL, DUKAT])('%s quotes its game text', (title) => {
    const row = rowOf(title);
    expect(gametextOf(title)).toContain(row.text.toLowerCase());
    expect(row.source).toBeUndefined();
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(title)!.abilities.some((a) => a.clause === row.text)).toBe(true);
  });

  it('time and limit them as their text does', () => {
    expect(rowOf(EDDINGTON)).toMatchObject({ limit: ONCE_EACH_TURN });
    expect(rowOf(EDDINGTON).window).not.toBe('facingDilemma');
    expect(rowOf(GOVAL).window).not.toBe('facingDilemma');
    expect(rowOf(GOVAL).limit).toBeUndefined();
    expect(rowOf(DUKAT)).toMatchObject({ window: 'facingDilemma', steps: [{ kind: 'modify', until: 'attempt' }] });
    expect(rowOf(DUKAT).limit).toBeUndefined();
    // Eddington's kill at the end of the turn, in his own words.
    expect(killsAtEndOfTurn(rowOf(EDDINGTON))).toBe(true);
    expect(triggerRowsOf(EDDINGTON).map((r) => [r.text, r.event.kind, r.useCost, r.afterAbility])).toEqual([
      ['If you do, he is killed at the end of this turn.', 'turnEnding', [{ kind: 'kill', of: { kind: 'thisCard' } }], 0],
    ]);
    expect(gametextOf(EDDINGTON)).toContain(triggerRowsOf(EDDINGTON)[0].text.toLowerCase());
  });
});

describe('Michael Eddington Loyal Leader (#2963)', () => {
  const s = deal({ crew: [EDDINGTON] });
  const eddington = inPlay(s, EDDINGTON).id;
  const index = rowOf(EDDINGTON).index;
  const use: GameAction = { type: 'useAttemptAbility', id: eddington, index, targetId: eddington, gains: ['Honor', 'Leadership'] };

  it('is offered while he attempts the mission, and not outside an attempt', () => {
    expect(offersOf(s, EDDINGTON).map((o) => o.id)).toEqual([eddington]);
    expect(offersOf(run(s, { type: 'endAttempt' }), EDDINGTON)).toEqual([]);
  });

  it('makes him attributes +3 with Honor and Leadership until the end of the attempt, once each turn, and kills him at the end of the turn', () => {
    const before = strength(s, eddington);
    const used = run(s, use);
    expect(strength(used, eddington)).toBe(before + 3);
    expect(skillsGained(used, eddington)).toEqual(['Honor', 'Leadership']);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/^Michael Eddington Loyal Leader: .*it is killed at the end of this turn$/);
    // Once each turn.
    expect(offersOf(used, EDDINGTON)).toEqual([]);
    expect(run(used, use)).toBe(used);
    // The dilemma's end does not end the change: it lasts the attempt.
    const resolved = resolve(used);
    expect(strength(resolved, eddington)).toBe(before + 3);
    expect(skillsGained(resolved, eddington)).toEqual(['Honor', 'Leadership']);
    const ended = run(used, { type: 'endAttempt' });
    expect(strength(ended, eddington)).toBe(before);
    expect(skillsGained(ended, eddington)).toEqual([]);
    // The end of the turn kills him.
    let end = ended;
    for (let i = 0; i < 5 && end.table.segment !== 'discard'; i++) end = run(end, { type: 'advanceSegment' });
    const offers = pendingTriggersOf(end).filter((o) => o.row.title === EDDINGTON);
    expect(offers.map((o) => o.source?.id)).toEqual([eddington]);
    const killed = run(end, { type: 'useTrigger', target: offers[0].target });
    expect(findInstanceAnywhere(killed.table, eddington)?.zone).toBe('discard');
  });

  it('sets up no kill when he is not used', () => {
    let end = run(s, { type: 'endAttempt' });
    for (let i = 0; i < 5 && end.table.segment !== 'discard'; i++) end = run(end, { type: 'advanceSegment' });
    expect(pendingTriggersOf(end).filter((o) => o.row.title === EDDINGTON)).toEqual([]);
  });
});

describe('Goval Follower of the One (#2963)', () => {
  const s = deal({ crew: [GOVAL], hand: [EQUIPMENT, EVENT, INTERRUPT] });
  const goval = inPlay(s, GOVAL).id;
  const index = rowOf(GOVAL).index;
  const equipment = find(s.table.hand, EQUIPMENT).id;
  const event = find(s.table.hand, EVENT).id;
  const interrupt = find(s.table.hand, INTERRUPT).id;
  const use = (g: GameState, id: string) => run(g, { type: 'useAttemptAbility', id: goval, index, targetId: goval, ids: [id] });

  it('is offered while he attempts the mission, and not with no equipment or event in hand', () => {
    expect(offersOf(s, GOVAL).map((o) => o.id)).toEqual([goval]);
    const noCost = { ...s, table: { ...s.table, hand: s.table.hand.filter((c) => !['equipment', 'event'].includes(c.card!.type)) } };
    expect(offersOf(noCost, GOVAL)).toEqual([]);
    expect(use(s, interrupt)).toBe(s);
    expect(offersOf(run(s, { type: 'endAttempt' }), GOVAL)).toEqual([]);
  });

  it('discards the card, and he is attributes +2 for each use until the end of the attempt', () => {
    const before = strength(s, goval);
    const once = use(s, equipment);
    expect(once.table.discard.map((c) => c.id)).toContain(equipment);
    expect(strength(once, goval)).toBe(before + 2);
    // No limit: another use, another cost.
    const twice = use(once, event);
    expect(twice.table.discard.map((c) => c.id)).toContain(event);
    expect(strength(twice, goval)).toBe(before + 4);
    expect(strength(resolve(twice), goval)).toBe(before + 4);
    expect(strength(run(twice, { type: 'endAttempt' }), goval)).toBe(before);
    expect(run(twice, { type: 'undo' }).table).toEqual(once.table);
  });
});

describe('Dukat Anjohl Tennan (#2963)', () => {
  const s = deal({ crew: [DUKAT], discard: [ANTHROPOLOGY, LEADERSHIP, NEITHER] });
  const dukat = inPlay(s, DUKAT).id;
  const index = rowOf(DUKAT).index;
  const odo = find(s.table.discard, ANTHROPOLOGY).id;
  const kira = find(s.table.discard, LEADERSHIP).id;
  const drone = find(s.table.discard, NEITHER).id;
  const use = (g: GameState, id: string) => run(g, { type: 'useAttemptAbility', id: dukat, index, targetId: dukat, ids: [id] });

  it('is offered while he faces a dilemma, and not with no Anthropology or Leadership personnel in the discard pile', () => {
    expect(facingOffersOf(s, DUKAT).map((o) => o.targetId)).toEqual([dukat]);
    expect(facingOffersOf(deal({ crew: [DUKAT], discard: [NEITHER] }), DUKAT)).toEqual([]);
    expect(use(s, drone)).toBe(s);
    // Once the dilemma is resolved, he faces none.
    expect(facingOffersOf(resolve(s), DUKAT)).toEqual([]);
  });

  it('removes the personnel from the game, and he is attributes +1 for each use until the end of the attempt', () => {
    const before = strength(s, dukat);
    const once = use(s, odo);
    expect(findInstanceAnywhere(once.table, odo)!.instance.removedFromGame).toBe(true);
    expect(strength(once, dukat)).toBe(before + 1);
    const twice = use(once, kira);
    expect(findInstanceAnywhere(twice.table, kira)!.instance.removedFromGame).toBe(true);
    expect(strength(twice, dukat)).toBe(before + 2);
    expect(twice.table.attempt?.timed?.every((t) => t.untilDilemma === undefined)).toBe(true);
    // The dilemma's end does not end it; the attempt's does.
    expect(strength(resolve(twice), dukat)).toBe(before + 2);
    expect(strength(run(twice, { type: 'endAttempt' }), dukat)).toBe(before);
    expect(run(twice, { type: 'undo' }).table).toEqual(once.table);
  });
});
