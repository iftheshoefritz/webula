// Issue #2565 (part 2 of #2477): Power Shift and Thirst for Knowledge, two events of the core read during a mission
// attempt: "(When/While) . . . is attempting a mission" triggers process and may be used at any time until the end of
// step 4.a (3.h), and until the end of the mission attempt (5.a) (Rulebook v4, Glossary › attempting missions, p. 16).
// The cards are read from the card data, on `?fixture=bot-drills` (an attempt at Bilana System, a 30-point space
// mission, with Bynars' Password revealed).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { attemptAbilitiesOf } from '../../../app/decks/practice/attemptAbilities';
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { attributeOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const dealTable = (cards: { crew?: string[]; core?: string[] }): TableState =>
  dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.core ? { core: rowsOf(...cards.core) } : {}),
  }).table;
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (t: TableState) => t.missions[t.attempt!.missionIndex].ships.find((sh) => sh.id === t.attempt!.shipId)!.crew ?? [];
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const attribute = (s: GameState, id: string, q: 'integrity' | 'cunning' | 'strength') =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), q);

describe('Power Shift (#2565)', () => {
  // "While your [Rom] personnel is attempting a mission, you may lose 5 points to make each of your [Rom] personnel
  // attributes +1 until the end of this mission attempt."
  const table = dealTable({
    crew: ['Mendak Duplicitous Admiral', 'Tomalak Irate Commander', 'Saavik Protegee'],
    core: ['Power Shift'],
  });
  const s = initialGameState({ ...table, score: 10 });
  const shift = find(s.table.core, 'Power Shift').id;
  const sela = find(crewOf(s.table), 'Mendak Duplicitous Admiral').id;
  const tomalak = find(crewOf(s.table), 'Tomalak Irate Commander').id;
  const saavik = find(crewOf(s.table), 'Saavik Protegee').id;
  const offers = (g: GameState) => attemptAbilitiesOf(g).filter((o) => o.name === 'Power Shift');

  it('quotes its clause, a "While" event of the core; its play requirement stays', () => {
    const row = rowOf('Power Shift');
    expect(gametextOf('Power Shift')).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'attempting', source: 'core' });
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf('Power Shift')!.abilities).toHaveLength(2);
  });

  it('is offered once, on the event, while a [Rom] personnel attempts', () => {
    expect(offers(s).map((o) => o.targetId)).toEqual([shift]);
    const none = initialGameState({ ...dealTable({ crew: ['Saavik Protegee'], core: ['Power Shift'] }), score: 10 });
    expect(offers(none)).toEqual([]);
  });

  it('is not offered, and refused, with no points to lose', () => {
    const broke = initialGameState({ ...table, score: 0 });
    expect(offers(broke)).toEqual([]);
    expect(run(broke, { type: 'useAttemptAbility', id: shift, index: rowOf('Power Shift').index, targetId: shift })).toBe(broke);
  });

  it('loses 5 points and makes each [Rom] personnel, and no other, attributes +1', () => {
    const index = offers(s)[0].ability.index;
    const used = run(s, { type: 'useAttemptAbility', id: shift, index, targetId: shift });
    expect(used.table.score).toBe(5);
    for (const id of [sela, tomalak])
      for (const q of ['integrity', 'cunning', 'strength'] as const) expect(attribute(used, id, q)).toBe(attribute(s, id, q) + 1);
    expect(attribute(used, saavik, 'cunning')).toBe(attribute(s, saavik, 'cunning'));
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^Power Shift: .*made .*Mendak Duplicitous Admiral.*Tomalak Irate Commander.* attributes \+1/,
    );
  });
});

describe('Thirst for Knowledge (#2565)', () => {
  // "While your personnel are attempting a space mission worth 35 or fewer points, if you command a completed space
  // mission, they are attributes +1."
  const CREW = ['Saavik Protegee'];
  const spaceIndex = (t: TableState) =>
    t.missions.findIndex((m, i) => i !== t.attempt!.missionIndex && String(m.mission?.card?.missiontype).toLowerCase() === 's');
  const withCompletedSpace = (t: TableState): TableState => {
    const i = spaceIndex(t);
    return { ...t, missions: t.missions.map((m, k) => (k === i ? { ...m, completed: true } : m)) };
  };
  const withPoints = (t: TableState, points: string): TableState => ({
    ...t,
    missions: t.missions.map((m, k) =>
      k === t.attempt!.missionIndex ? { ...m, mission: { ...m.mission!, card: { ...m.mission!.card!, points } } } : m,
    ),
  });
  const botAttrsOf = (t: TableState) => {
    const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(t, t.attempt!.missionIndex, t.attempt!.shipId, true));
    const saavik = find(crewOf(t), 'Saavik Protegee').id;
    return attempt.personnel[personnelIds.indexOf(saavik)].attrs;
  };
  // The attempt is at Bilana System aboard a ship with a printed attribute over 8, so the mission is worth 10 more than its
  // printed points (#2926): a printed 25 makes it worth 35.
  const at35 = (t: TableState) => withPoints(t, '25');
  const base = at35(withCompletedSpace(dealTable({ crew: CREW })));
  const thirst = at35(withCompletedSpace(dealTable({ crew: CREW, core: ['Thirst for Knowledge'] })));

  it('quotes its clause, a core gain to each attempting personnel; its cost model stays', () => {
    const abilities = cardDefinitionOf('Thirst for Knowledge')!.abilities;
    expect(abilities).toHaveLength(2);
    expect(gametextOf('Thirst for Knowledge')).toContain(abilities[0].clause.toLowerCase());
    expect(spaceIndex(base)).toBeGreaterThanOrEqual(0);
  });

  it('gives each attempting personnel attributes +1 at a space mission worth 35 or fewer with a completed space mission', () => {
    const [i, c, s] = botAttrsOf(base);
    expect(botAttrsOf(thirst)).toEqual([i + 1, c + 1, s + 1]);
  });

  it('gives nothing with no completed space mission', () => {
    const none = at35(dealTable({ crew: CREW, core: ['Thirst for Knowledge'] }));
    expect(botAttrsOf(none)).toEqual(botAttrsOf(at35(dealTable({ crew: CREW }))));
  });

  it('gives nothing at a mission worth more than 35 points', () => {
    expect(botAttrsOf(withPoints(thirst, '40'))).toEqual(botAttrsOf(withPoints(base, '40')));
    // Bilana System as printed, 30 points, is worth 40 in this attempt (#2926).
    expect(botAttrsOf(withPoints(thirst, '30'))).toEqual(botAttrsOf(withPoints(base, '30')));
  });

  it('does not change the attributes the table shows', () => {
    const s = initialGameState(thirst);
    const b = initialGameState(base);
    const of = (g: GameState) => attribute(g, find(crewOf(g.table), 'Saavik Protegee').id, 'cunning');
    expect(of(s)).toBe(of(b));
  });
});
