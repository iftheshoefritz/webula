// Issue #2610 (part of #2361): the interrupts that, while your personnel is facing a dilemma, make that personnel and
// each personnel of the same kind present lose a skill or keyword the player names, until the end of the dilemma. Each is
// an attempt ability of the hand (`source: 'hand'`), its lose step of one named value to `involved`, and its use plays it
// to the discard pile (Types of Cards › Interrupt, p. 5). Glossary › modifications (p. 18): "4) Lose: Any effects that
// completely remove an aspect of a card without regard to amount occur." So every level of the named skill goes.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { fromSavedGame, toSavedGame } from '../../../app/decks/practice/savedGame';
import {
  findInstanceAnywhere,
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type TableAction,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import type { DeckList } from '../../../types';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, valuePickStepsOf } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { groupOf, keywordsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills`: Bynars' Password, "Unless you have a personnel who has 2 Engineer or a personnel who has 2
// Programming, …", revealed at Bilana System, with `crew` at the end of the crew and `hand` at the end of the hand.
const deal = (crew: string[], hand: string[]): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(...crew), hand: rowsOf(...hand) });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) => s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
const inPlay = (s: GameState, name: string) => find(crewOf(s).crew ?? [], name);
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const gametextOf = (title: string) => String(cardData.find((r) => r.originalName === title)!.gametext);
const rowOf = (title: string, index = 0) => ATTEMPT_ABILITIES.find((a) => a.title === title && a.index === index)!;
// The skills of a personnel as the bot reads them, with the card text on.
const botSkills = (s: GameState, id: string) =>
  String(
    pileTableInputOf(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId, true).cards.find((c) => c.id === id)!.card?.skills,
  );
const keywords = (s: GameState, id: string) => {
  const { view } = tableReadOf(s.table);
  return keywordsOf(view, groupOf(view, id)!.card);
};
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

describe('the rows (#2610)', () => {
  it.each([
    ['Reconfigure', 0],
    ['Deleted Subroutines', 1],
  ])('%s quotes its game text, an interrupt of the hand when facing a dilemma', (title, index) => {
    const row = rowOf(title, index);
    expect(gametextOf(title)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
    expect(row.steps).toEqual([expect.objectContaining({ kind: 'lose', target: 'involved', until: 'dilemma' })]);
    expect(attemptAbilityRowValid(row)).toBe(true);
    for (const ability of cardDefinitionOf(title)!.abilities) expect(ability.opens).toEqual({ when: 'dilemma.action' });
  });
});

describe('Reconfigure (#2610)', () => {
  const s = deal(['Five of Twelve Secondary Adjunct of Trimatrix 942', 'Examination Drone'], ['Reconfigure']);
  const five = inPlay(s, 'Five of Twelve Secondary Adjunct of Trimatrix 942').id;
  const examination = inPlay(s, 'Examination Drone').id;
  const reconfigure = find(s.table.hand, 'Reconfigure').id;
  const nonPersonnel = () => s.table.hand.find((c) => c.id !== reconfigure && c.card?.type !== 'personnel')!;
  const step = valuePickStepsOf(rowOf('Reconfigure'))[0];

  it('is one offer for the [Bor] personnel facing the dilemma, since each of them loses the named value', () => {
    const borg = (crewOf(s).crew ?? []).filter((c) => /borg/i.test(String(c.card?.affiliation))).map((c) => c.id);
    expect(borg.length).toBeGreaterThan(1);
    expect(offersOf(s, 'Reconfigure').map((o) => o.targetId)).toEqual([borg[0]]);
    expect(offersOf(deal([], ['Reconfigure']), 'Reconfigure')).toEqual([]);
  });

  it('offers every skill and keyword, those someone in the group has first', () => {
    const keys = gainOptionsOf(s.table, step, five).map((o) => o.key);
    expect(keys).toEqual(expect.arrayContaining(['Navigation', 'Drone (keyword)', 'Acquisition']));
    expect(keys.indexOf('Navigation')).toBeLessThan(keys.indexOf('Acquisition'));
    expect(keys.indexOf('Drone (keyword)')).toBeLessThan(keys.indexOf('Acquisition'));
  });

  it('makes that [Bor] personnel and each [Bor] personnel present lose the named skill until the end of the dilemma', () => {
    const paid = nonPersonnel();
    const used = run(s, { type: 'useAttemptAbility', id: reconfigure, index: 0, targetId: five, gains: ['Anthropology'], ids: [paid.id] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([reconfigure, paid.id]));
    expect(used.table.attempt?.timed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ targetId: five, lostSkills: ['Anthropology'], untilDilemma: s.table.dilemmaStack[0].id }),
        expect.objectContaining({ targetId: examination, lostSkills: ['Anthropology'] }),
      ]),
    );
    expect(botSkills(used, five)).not.toMatch(/Anthropology/i);
    expect(botSkills(used, examination)).not.toMatch(/Anthropology/i);
    expect(botSkills(used, examination)).toMatch(/Archaeology/i);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/^Reconfigure: played it, discarded .+, made .*Examination Drone.* lose Anthropology/);
    expect(botSkills(resolve(used), examination)).toMatch(/Anthropology/i);
  });

  it('makes them lose a named keyword, as the keyword readers read it', () => {
    expect(keywords(s, five)).toContain('drone');
    const used = run(s, {
      type: 'useAttemptAbility',
      id: reconfigure,
      index: 0,
      targetId: five,
      gains: ['Drone (keyword)'],
      ids: [nonPersonnel().id],
    });
    expect(keywords(used, five)).not.toContain('drone');
    expect(keywords(used, examination)).not.toContain('drone');
    expect(keywords(resolve(used), five)).toContain('drone');
  });

  it('removes every level of the named skill', () => {
    const one = deal(['One Peerless'], ['Reconfigure']);
    const peerless = inPlay(one, 'One Peerless').id;
    const id = find(one.table.hand, 'Reconfigure').id;
    const pay = one.table.hand.find((c) => c.id !== id && c.card?.type !== 'personnel')!;
    expect(botSkills(one, peerless)).toMatch(/2 Engineer/i);
    const used = run(one, { type: 'useAttemptAbility', id, index: 0, targetId: peerless, gains: ['Engineer'], ids: [pay.id] });
    expect(botSkills(used, peerless)).not.toMatch(/Engineer/i);
    expect(botSkills(used, peerless)).toMatch(/Programming Programming|2 Programming/i);
  });

  it('cannot be paid with a personnel card, and is not offered with only personnel to discard', () => {
    const alone = deal(['Examination Drone'], ['Reconfigure']);
    const hand = alone.table.hand.filter((c) => c.card?.originalName === 'Reconfigure' || c.card?.type === 'personnel');
    const personnelOnly = { ...alone, table: { ...alone.table, hand } };
    expect(offersOf(personnelOnly, 'Reconfigure')).toEqual([]);
    const id = find(personnelOnly.table.hand, 'Reconfigure').id;
    const person = hand.find((c) => c.card?.type === 'personnel');
    if (person) {
      const drone = inPlay(personnelOnly, 'Examination Drone').id;
      expect(
        run(personnelOnly, { type: 'useAttemptAbility', id, index: 0, targetId: drone, gains: ['Anthropology'], ids: [person.id] }),
      ).toBe(personnelOnly);
    }
  });
});

describe('Deleted Subroutines, its second option (#2610)', () => {
  const s = deal(
    ["Satan's Robot Dangerous Minion", 'Dr. Lewis Zimmerman Diagnostic Program Alpha One One', 'Aikido'],
    ['Deleted Subroutines'],
  );
  const robot = inPlay(s, "Satan's Robot Dangerous Minion").id;
  const zimmerman = inPlay(s, 'Dr. Lewis Zimmerman Diagnostic Program Alpha One One').id;
  const aikido = inPlay(s, 'Aikido').id;
  const deleted = find(s.table.hand, 'Deleted Subroutines').id;
  const step = valuePickStepsOf(rowOf('Deleted Subroutines', 1))[0];

  it('is offered to each Hologram facing the dilemma, with the skills that Hologram has', () => {
    const targets = offersOf(s, 'Deleted Subroutines')
      .filter((o) => o.ability.index === 1)
      .map((o) => o.targetId);
    expect(targets).toEqual(expect.arrayContaining([robot, zimmerman, aikido]));
    expect(gainOptionsOf(s.table, step, robot).map((o) => o.key)).toEqual(['Engineer', 'Programming', 'Security']);
  });

  it('makes that Hologram and each Hologram present lose the skill, and refuses a skill it lacks', () => {
    const other = s.table.hand.find((c) => c.id !== deleted)!;
    expect(run(s, { type: 'useAttemptAbility', id: deleted, index: 1, targetId: robot, gains: ['Honor'], ids: [other.id] })).toBe(s);
    const used = run(s, { type: 'useAttemptAbility', id: deleted, index: 1, targetId: robot, gains: ['Engineer'], ids: [other.id] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([deleted, other.id]));
    expect(botSkills(used, robot)).not.toMatch(/Engineer/i);
    expect(botSkills(used, zimmerman)).not.toMatch(/Engineer/i);
    expect(botSkills(used, aikido)).toMatch(/Honor/i);
    expect(findInstanceAnywhere(used.table, deleted)).toBeDefined();
    expect(botSkills(resolve(used), robot)).toMatch(/Engineer/i);
  });
});

describe('the save of a named loss (#2610)', () => {
  it('keeps the lost skills and keywords, and refuses a skill that is none', () => {
    const deck = {
      mission: { count: 1, row: { collectorsinfo: '1M1', name: 'Mission', type: 'mission', missiontype: 'p' } },
    } as unknown as DeckList;
    const dealt: TableState = {
      ...initialTableState,
      opponent: 'bot',
      missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
        mission: i === 0 ? ({ id: 'card-1', card: { ...deck.mission.row }, face: 'up' } as CardInstance) : null,
        ships: [],
        awayTeam: [],
        underMission: [],
      })),
    };
    const restoreWith = (timed: Record<string, unknown>) => {
      const save = toSavedGame(dealt, deck, 'builder');
      const attempt = { missionIndex: 0, personnel: 3, subtract: 0, phase: 'face', drawn: 2, botDraw: 2, botSpend: 9, timed: [timed] };
      return fromSavedGame(JSON.stringify({ ...save, table: { ...save.table, attempt } }), deck)!.table.attempt;
    };
    const base = { title: 'Reconfigure', sourceId: 'card-9', targetId: 'card-2', changes: {} };
    expect(restoreWith({ ...base, lostSkills: ['Engineer'], lostKeywords: ['drone'] })?.timed).toEqual([
      { ...base, lostSkills: ['Engineer'], lostKeywords: ['drone'] },
    ]);
    expect(restoreWith({ ...base, lostSkills: ['Nope'] })?.timed ?? []).toEqual([]);
  });
});

describe('the requirement check of a named loss (#2610)', () => {
  it("leaves Bynars' Password unmet when the group met it only through the lost skill", () => {
    const s = deal(["Satan's Robot Dangerous Minion"], ['Deleted Subroutines']);
    const robot = inPlay(s, "Satan's Robot Dangerous Minion").id;
    const deleted = find(s.table.hand, 'Deleted Subroutines').id;
    const preview = (g: GameState) => {
      const r = botResolveOf(g.table);
      return r.resolvable ? r.preview : `no Resolve: ${r.reason}`;
    };
    expect(preview(s)).toMatch(/^No effect/);
    const other = s.table.hand.find((c) => c.id !== deleted)!;
    const used = run(s, { type: 'useAttemptAbility', id: deleted, index: 1, targetId: robot, gains: ['Engineer'], ids: [other.id] });
    expect(preview(used)).not.toMatch(/^No effect/);
  });
});
