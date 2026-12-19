// Issue #2398 (batch 2 of #2361): the interrupts that, when your personnel is facing a dilemma, make him or her gain
// the skills or attributes of another personnel. Each is an attempt ability of the hand (`source: 'hand'`), offered on
// the revealed dilemma and between its actions as Security Drills is, and its use plays it to the discard pile: "An
// interrupt is a card representing an important occurrence, which you destroy (place in your discard pile) after you
// play it." (Types of Cards › Interrupt, p. 5). Rulebook v4, Play and Draw Cards › Skills, p. 9: "If a personnel gains a
// skill he or she already has, it increases his or her level of that skill."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { findInstanceAnywhere, tableReducer, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf, skillLevelsOf } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf, groupOf, keywordsOf, timedSkillsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System) with the cards of a test: `crew` at the end of the
// crew, `hand` at the end of the hand and `discard` in the discard pile.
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
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const attribute = (s: GameState, id: string, q: 'integrity' | 'cunning' | 'strength') =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), q);
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const resolve = (s: GameState): GameState => {
  const r = botResolveOf(s.table);
  if (!r.resolvable) throw new Error('not resolvable');
  const top = s.table.dilemmaStack[0];
  const action: TableAction = {
    type: 'resolveDilemma',
    dilemmaId: top.id,
    dilemma: "Bynars' Password",
    changes: r.changes,
    notes: r.notes,
    ...(r.move ? { move: r.move } : {}),
  };
  return run(s, action);
};

const TITLES = ['The Promise', 'Covenant', 'The Enemy of My Enemy', 'Fitting In', 'Honatta', 'Neural Transceiver'];

describe('the rows (#2398)', () => {
  it.each(TITLES)('%s quotes its game text, an interrupt of the hand while facing a dilemma', (title) => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === title)!;
    expect(gametextOf(title)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
    expect(gainStepsOf(row).length).toBeGreaterThan(0);
    expect(attemptAbilityRowValid(row)).toBe(true);
    // A "When" opens at the moments of the facing, a "While" during it (Play and Draw Cards › Paying Costs, p. 8).
    const opens = cardDefinitionOf(title)!.abilities[0].opens;
    expect(opens).toEqual(title === 'Honatta' ? { while: 'personnelFacing', during: 'facingDilemma' } : { when: 'dilemma.action' });
  });

  it('reads a skills cell once per level', () => {
    expect(skillLevelsOf('2 Honor Officer Physics 2 Security')).toEqual(['Honor', 'Honor', 'Officer', 'Physics', 'Security', 'Security']);
  });
});

describe('The Promise (#2398)', () => {
  const s = deal({ crew: ['Korath Duplicitous Tinkerer'], hand: ['The Promise'], discard: ['Worf Son of Mogh'] });
  const korath = inPlay(s, 'Korath Duplicitous Tinkerer').id;
  const promise = find(s.table.hand, 'The Promise').id;
  const worf = find(s.table.discard, 'Worf Son of Mogh').id;

  it('is offered for the [Kli] personnel only, and not with no [Kli] personnel in the discard pile', () => {
    expect(offersOf(s, 'The Promise').map((o) => o.targetId)).toEqual([korath]);
    expect(offersOf(deal({ crew: ['Korath Duplicitous Tinkerer'], hand: ['The Promise'] }), 'The Promise')).toEqual([]);
  });

  it('plays it, adds all skills and attributes of the [Kli] personnel, until the end of that dilemma', () => {
    const before = attribute(s, korath, 'strength');
    const used = run(s, { type: 'useAttemptAbility', id: promise, index: 0, targetId: korath, gains: [worf] });
    expect(used.table.discard.map((c) => c.id)).toContain(promise);
    expect(used.table.hand.map((c) => c.id)).not.toContain(promise);
    expect(attribute(used, korath, 'strength')).toBe(before + 8);
    expect(skillsGained(used, korath)).toEqual(['Honor', 'Honor', 'Officer', 'Physics', 'Security', 'Security']);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBe(s.table.dilemmaStack[0].id);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      "The Promise: played it, made Korath Duplicitous Tinkerer Integrity +8, Cunning +5, Strength +8 and gain 2 Honor, Officer, Physics and 2 Security (from Worf Son of Mogh) until the end of Bynars' Password",
    );
    const events = gameEventsOf(used.log.at(-1)!, used.table).filter((e) => e.kind === 'skillGained');
    expect(events.map((e) => (e.kind === 'skillGained' ? e.skill : ''))).toEqual(['Honor', 'Officer', 'Physics', 'Security']);
    // One undo takes back the use and the play.
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
    // The Resolve ends the dilemma, and the gain with it.
    expect(attribute(resolve(used), korath, 'strength')).toBe(before);
    // A source that is not a [Kli] personnel of the discard pile is refused.
    expect(run(s, { type: 'useAttemptAbility', id: promise, index: 0, targetId: korath, gains: [korath] })).toBe(s);
    expect(run(s, { type: 'useAttemptAbility', id: promise, index: 0, targetId: korath })).toBe(s);
  });
});

describe('Covenant (#2398)', () => {
  const s = deal({
    crew: ['Day Kannu Field Colonel', 'Korath Duplicitous Tinkerer'],
    hand: ['Covenant'],
    discard: ['Yarka Harbinger of the Prophets'],
  });
  const day = inPlay(s, 'Day Kannu Field Colonel').id;
  const covenant = find(s.table.hand, 'Covenant').id;
  const yarka = find(s.table.discard, 'Yarka Harbinger of the Prophets').id;

  it('is offered for the [Baj] Treachery personnel, with one pick of the card the cost removes', () => {
    expect(offersOf(s, 'Covenant').map((o) => o.targetId)).toEqual([day]);
    const step = gainStepsOf(offersOf(s, 'Covenant')[0].ability)[0];
    expect(gainOptionsOf(s.table, step, day).map((o) => o.key)).toEqual(['cost']);
  });

  it('removes the [Baj] personnel from the game, and copies it until the end of the mission attempt', () => {
    const used = run(s, { type: 'useAttemptAbility', id: covenant, index: 0, targetId: day, gains: ['cost'], ids: [yarka] });
    expect(findInstanceAnywhere(used.table, yarka)?.instance.removedFromGame).toBe(true);
    expect(skillsGained(used, day)).toEqual(['Anthropology', 'Archaeology', 'Physics']);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBeUndefined();
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^Covenant: played it, removed Yarka Harbinger of the Prophets from the game, made Day Kannu Field Colonel .* \(from Yarka Harbinger of the Prophets\) until the end of this mission attempt$/,
    );
    // It outlasts the dilemma.
    expect(skillsGained(resolve(used), day)).toEqual(['Anthropology', 'Archaeology', 'Physics']);
    // A pick the cost cannot take is refused.
    expect(run(s, { type: 'useAttemptAbility', id: covenant, index: 0, targetId: day, gains: ['cost'], ids: [day] })).toBe(s);
  });
});

describe('The Enemy of My Enemy (#2398)', () => {
  const s = deal({ crew: ['Enabran Tain Head of the Obsidian Order'], hand: ['The Enemy of My Enemy'], discard: ['Goran'] });
  const tain = inPlay(s, 'Enabran Tain Head of the Obsidian Order').id;
  const enemy = find(s.table.hand, 'The Enemy of My Enemy').id;
  const goran = find(s.table.discard, 'Goran').id;

  it('discards the top three cards of the deck and copies the skills, attributes and keywords', () => {
    const top = s.table.drawDeck.slice(0, 3).map((c) => c.id);
    const used = run(s, { type: 'useAttemptAbility', id: enemy, index: 0, targetId: tain, gains: [goran] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining(top));
    const { view } = tableReadOf(used.table);
    expect(keywordsOf(view, groupOf(view, tain)!.card)).toContain('infiltrator');
    expect(skillsGained(used, tain)).toEqual(['Biology', 'Intelligence', 'Medical', 'Transporters']);
    expect(logEntryText(used.log.at(-1)!)).toContain('and gain Biology, Intelligence, Medical, Transporters and infiltrator (from Goran)');
    // Not offered with fewer than three cards in the draw deck.
    const short = { ...s, table: { ...s.table, drawDeck: s.table.drawDeck.slice(0, 2) } };
    expect(offersOf(short, 'The Enemy of My Enemy')).toEqual([]);
  });
});

describe('Fitting In (#2398)', () => {
  const s = deal({ crew: ['Korath Duplicitous Tinkerer', 'Kruge Instinctive Commander'], hand: ['Fitting In'] });
  const korath = inPlay(s, 'Korath Duplicitous Tinkerer').id;
  const fitting = find(s.table.hand, 'Fitting In').id;
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;

  it('offers each attribute of each [Fut] personnel present, and each skill of each [Pa] personnel present', () => {
    const step = gainStepsOf(offersOf(s, 'Fitting In')[0].ability)[0];
    const keys = gainOptionsOf(s.table, step, korath).map((o) => o.key);
    expect(keys).toEqual(expect.arrayContaining([`${seven}:integrity`, `${seven}:cunning`, `${seven}:strength`]));
    // Kruge has [Pa]: another personnel gains a skill of his, and he gains none of his own.
    const kruge = inPlay(s, 'Kruge Instinctive Commander').id;
    const other = gainOptionsOf(s.table, step, korath).map((o) => o.key);
    expect(other).toEqual(expect.arrayContaining(['skill:Astrometrics', 'skill:Intelligence', 'skill:Officer', 'skill:Treachery']));
    expect(gainOptionsOf(s.table, step, kruge).some((o) => o.key.startsWith('skill:'))).toBe(false);
  });

  it('adds the chosen attribute until the end of that dilemma', () => {
    const before = attribute(s, korath, 'cunning');
    const used = run(s, { type: 'useAttemptAbility', id: fitting, index: 0, targetId: korath, gains: [`${seven}:cunning`] });
    expect(attribute(used, korath, 'cunning')).toBe(before + attribute(s, seven, 'cunning'));
    expect(attribute(used, korath, 'integrity')).toBe(attribute(s, korath, 'integrity'));
    expect(attribute(resolve(used), korath, 'cunning')).toBe(before);
  });
});

describe('Honatta (#2398)', () => {
  const s = deal({ crew: ['Bridon', 'Danara Pel Loving Life'], hand: ['Honatta'] });
  const bridon = inPlay(s, 'Bridon').id;
  const danara = inPlay(s, 'Danara Pel Loving Life').id;
  const honatta = find(s.table.hand, 'Honatta').id;

  it('is offered for the non-Medical [Vid] personnel only, with two gains while no mission is completed', () => {
    expect(offersOf(s, 'Honatta').map((o) => o.targetId)).toEqual([bridon]);
    const [copy, choice] = gainStepsOf(offersOf(s, 'Honatta')[0].ability);
    expect(gainOptionsOf(s.table, copy, bridon).map((o) => o.key)).toEqual([danara]);
    expect(gainOptionsOf(s.table, choice, bridon).map((o) => o.key)).toContain('Acquisition');
  });

  it('gains the skills of the Medical personnel and a skill of the choice, until the end of the attempt', () => {
    const used = run(s, { type: 'useAttemptAbility', id: honatta, index: 0, targetId: bridon, gains: [danara, 'Acquisition'] });
    expect(skillsGained(used, bridon)).toEqual(['Biology', 'Honor', 'Medical', 'Navigation', 'Programming', 'Acquisition']);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/until the end of this mission attempt$/);
    expect(run(s, { type: 'useAttemptAbility', id: honatta, index: 0, targetId: bridon, gains: [danara] })).toBe(s);
  });

  it('gains no skill of the choice once the player commands a completed mission', () => {
    const slot = s.table.attempt!.missionIndex === 0 ? 1 : 0;
    const missions = s.table.missions.map((m, i) => (i === slot ? { ...m, completed: true } : m));
    const done = { ...s, table: { ...s.table, missions } };
    const used = run(done, { type: 'useAttemptAbility', id: honatta, index: 0, targetId: bridon, gains: [danara] });
    expect(skillsGained(used, bridon)).toEqual(['Biology', 'Honor', 'Medical', 'Navigation', 'Programming']);
    expect(run(done, { type: 'useAttemptAbility', id: honatta, index: 0, targetId: bridon, gains: [danara, 'Acquisition'] })).toBe(done);
  });
});

describe('Neural Transceiver (#2398)', () => {
  const s = deal({ crew: ['Borg Queen Perfectionist', 'Annexation Drone'], hand: ['Neural Transceiver'] });
  const queen = inPlay(s, 'Borg Queen Perfectionist').id;
  const neural = find(s.table.hand, 'Neural Transceiver').id;

  it('is offered for the unique [Bor] personnel only, with the skills of the personnel the player commands', () => {
    expect(offersOf(s, 'Neural Transceiver').map((o) => o.targetId)).toEqual([queen]);
    const step = gainStepsOf(offersOf(s, 'Neural Transceiver')[0].ability)[0];
    expect(gainOptionsOf(s.table, step, queen).map((o) => o.key)).toEqual(
      expect.arrayContaining(['skill:Geology', 'skill:Medical', 'skill:Treachery']),
    );
  });

  it('discards the top card, and the skill lasts until the end of the turn, past the attempt', () => {
    const top = s.table.drawDeck[0].id;
    const used = run(s, { type: 'useAttemptAbility', id: neural, index: 0, targetId: queen, gains: ['skill:Geology'] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([top, neural]));
    expect(used.table.turnTimed).toEqual([expect.objectContaining({ targetId: queen, skills: ['Geology'] })]);
    expect(skillsGained(used, queen)).toEqual(['Geology']);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/gain Geology \(from .*\) until the end of the turn$/);
    const ended = { ...used, table: tableReducer(used.table, { type: 'endAttempt' }) };
    expect(skillsGained(ended, queen)).toEqual(['Geology']);
    const next = tableReducer(ended.table, { type: 'nextTurn' });
    expect(next.turnTimed).toBeUndefined();
  });
});
