// Issue #2399 (batch 3 of #2361): the interrupts that, while your personnel is facing a dilemma, give a named skill, a
// counted attribute bonus, or the loss of skills, until the end of the dilemma or the attempt. Each is an attempt
// ability of the hand (`source: 'hand'`), offered on the revealed dilemma as Security Drills is, and its use plays it to
// the discard pile: "An interrupt is a card representing an important occurrence, which you destroy (place in your
// discard pile) after you play it." (Types of Cards › Interrupt, p. 5). Rulebook v4, Play and Draw Cards › Skills, p. 9:
// "If a personnel gains a skill he or she already has, it increases his or her level of that skill."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, tableReducer, type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { botResolveOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { shipAttributesOnTable } from '../../../app/decks/practice/attributeModels';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf, timedSkillLossOf, timedSkillsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, a space mission) with the cards of a test: `crew`
// at the end of the crew, `hand` at the end of the hand.
const deal = (cards: { crew?: string[]; hand?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) => s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
const inPlay = (s: GameState, name: string) => find(crewOf(s).crew ?? [], name);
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

const TITLES = [
  'Natural Instincts',
  'Driven',
  'Infinite Combinations',
  'Common Enemy',
  'Relative Dimensions',
  'Stricken Dumb',
  'Strength for Our Struggle',
];
const WHILE_TITLES = ['Infinite Combinations', 'Common Enemy', 'Relative Dimensions'];

describe('the rows (#2399)', () => {
  it.each(TITLES)('%s quotes its game text, an interrupt of the hand while facing a dilemma', (title) => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === title)!;
    expect(gametextOf(title)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
    expect(attemptAbilityRowValid(row)).toBe(true);
    // "Interrupts will indicate when they can be used by using the word "when" …, the word "while" …" (Play and Draw
    // Cards, p. 8): a "When" opens at the moments of the facing, a "While" during it.
    const opens = cardDefinitionOf(title)!.abilities[0].opens;
    expect(opens).toEqual(
      WHILE_TITLES.includes(title) ? { while: 'personnelFacing', during: 'facingDilemma' } : { when: 'dilemma.action' },
    );
  });
});

describe('Natural Instincts (#2399)', () => {
  const s = deal({ crew: ['Kulan Militia Soldier'], hand: ['Natural Instincts'] });
  const kulan = inPlay(s, 'Kulan Militia Soldier').id;
  const natural = find(s.table.hand, 'Natural Instincts').id;

  it('is offered for the Bajoran Resistance personnel, with the skills none of the facing personnel has', () => {
    const offers = offersOf(s, 'Natural Instincts');
    expect(offers.map((o) => o.targetId)).toEqual([kulan]);
    const keys = gainOptionsOf(s.table, gainStepsOf(ATTEMPT_ABILITIES.find((a) => a.title === 'Natural Instincts')!)[0], kulan).map(
      (o) => o.key,
    );
    // Kulan has Engineer, so Engineer is never named.
    expect(keys).not.toContain('Engineer');
    expect(keys.length).toBeGreaterThan(0);
    const held = new Set((crewOf(s).crew ?? []).flatMap((c) => String(c.card?.skills ?? '').split(/[^A-Za-z]+/)));
    for (const k of keys) expect(held.has(k)).toBe(false);
  });

  it('gains the named skill until the end of that dilemma, and refuses a skill a facing personnel has', () => {
    const step = gainStepsOf(ATTEMPT_ABILITIES.find((a) => a.title === 'Natural Instincts')!)[0];
    const skill = gainOptionsOf(s.table, step, kulan)[0].key;
    const used = run(s, { type: 'useAttemptAbility', id: natural, index: 0, targetId: kulan, gains: [skill] });
    expect(used.table.discard.map((c) => c.id)).toContain(natural);
    expect(skillsGained(used, kulan)).toEqual([skill]);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      `Natural Instincts: played it, made Kulan Militia Soldier gain ${skill} until the end of Bynars' Password`,
    );
    expect(skillsGained(resolve(used), kulan)).toEqual([]);
    expect(run(s, { type: 'useAttemptAbility', id: natural, index: 0, targetId: kulan, gains: ['Engineer'] })).toBe(s);
  });
});

describe('Driven (#2399)', () => {
  const s = deal({ crew: ['James T. Kirk Original Thinker'], hand: ['Driven', 'Saavik Protegee'] });
  const kirk = inPlay(s, 'James T. Kirk Original Thinker').id;
  const driven = find(s.table.hand, 'Driven').id;
  const saavik = find(s.table.hand, 'Saavik Protegee').id;

  it('is offered for the [TOS] Officer while the hand holds another, with attributes +5 or any skill', () => {
    expect(offersOf(s, 'Driven').map((o) => o.targetId)).toEqual([kirk]);
    expect(offersOf(deal({ crew: ['James T. Kirk Original Thinker'], hand: ['Driven'] }), 'Driven')).toEqual([]);
    const step = gainStepsOf(ATTEMPT_ABILITIES.find((a) => a.title === 'Driven')!)[0];
    const keys = gainOptionsOf(s.table, step, kirk).map((o) => o.key);
    expect(keys[0]).toBe('attributes');
    expect(keys).toEqual(expect.arrayContaining(['Acquisition', 'Officer', 'Treachery']));
  });

  it('discards the [TOS] Officer, and makes him attributes +5 until the end of that dilemma', () => {
    const before = attribute(s, kirk, 'cunning');
    const used = run(s, { type: 'useAttemptAbility', id: driven, index: 0, targetId: kirk, gains: ['attributes'], ids: [saavik] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([driven, saavik]));
    expect(attribute(used, kirk, 'cunning')).toBe(before + 5);
    expect(skillsGained(used, kirk)).toEqual([]);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      "Driven: played it, discarded Saavik Protegee, made James T. Kirk Original Thinker attributes +5 until the end of Bynars' Password",
    );
    expect(attribute(resolve(used), kirk, 'cunning')).toBe(before);
  });

  it('or gains a skill of the choice, not both', () => {
    const used = run(s, { type: 'useAttemptAbility', id: driven, index: 0, targetId: kirk, gains: ['Treachery'], ids: [saavik] });
    expect(skillsGained(used, kirk)).toEqual(['Treachery']);
    expect(attribute(used, kirk, 'cunning')).toBe(attribute(s, kirk, 'cunning'));
    // The cost takes a [TOS] Officer of the hand, never another card.
    expect(run(s, { type: 'useAttemptAbility', id: driven, index: 0, targetId: kirk, gains: ['Treachery'], ids: [kirk] })).toBe(s);
  });
});

describe('Infinite Combinations (#2399)', () => {
  // Saavik is a Vulcan, Kirk and Marlena Moreau are Humans.
  const s = deal({ crew: ['Saavik Protegee'], hand: ['Infinite Combinations', 'James T. Kirk Original Thinker'] });
  const saavik = inPlay(s, 'Saavik Protegee').id;
  const infinite = find(s.table.hand, 'Infinite Combinations').id;
  const kirk = find(s.table.hand, 'James T. Kirk Original Thinker').id;

  it('needs a personnel in hand of a species the target does not have', () => {
    expect(offersOf(s, 'Infinite Combinations').map((o) => o.targetId)).toContain(saavik);
    const human = deal({ crew: ['Marlena Moreau'], hand: ['Infinite Combinations', 'James T. Kirk Original Thinker'] });
    expect(offersOf(human, 'Infinite Combinations').map((o) => o.targetId)).not.toContain(inPlay(human, 'Marlena Moreau').id);
    const marlena = inPlay(human, 'Marlena Moreau').id;
    const human2 = find(human.table.hand, 'James T. Kirk Original Thinker').id;
    const ic = find(human.table.hand, 'Infinite Combinations').id;
    expect(run(human, { type: 'useAttemptAbility', id: ic, index: 0, targetId: marlena, gains: ['every'], ids: [human2] })).toBe(human);
  });

  it('makes him or her attributes +2 and one level of every skill he or she has, until the end of that dilemma', () => {
    const before = attribute(s, saavik, 'strength');
    const used = run(s, { type: 'useAttemptAbility', id: infinite, index: 0, targetId: saavik, gains: ['every'], ids: [kirk] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([infinite, kirk]));
    expect(attribute(used, saavik, 'strength')).toBe(before + 2);
    expect(skillsGained(used, saavik)).toEqual(['Law', 'Leadership', 'Navigation', 'Officer']);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      "Infinite Combinations: played it, discarded James T. Kirk Original Thinker, made Saavik Protegee attributes +2 and gain Law, Leadership, Navigation and Officer until the end of Bynars' Password",
    );
    const after = resolve(used);
    expect(attribute(after, saavik, 'strength')).toBe(before);
    expect(skillsGained(after, saavik)).toEqual([]);
  });
});

describe('Strength for Our Struggle (#2399)', () => {
  const s = deal({ crew: ['Shankar Maquis Soldier'], hand: ['Strength for Our Struggle'] });
  const shankar = inPlay(s, 'Shankar Maquis Soldier').id;
  const strength = find(s.table.hand, 'Strength for Our Struggle').id;

  it('is offered for the [Maq] personnel, and gains one level of each skill he has', () => {
    expect(offersOf(s, 'Strength for Our Struggle').map((o) => o.targetId)).toEqual([shankar]);
    const used = run(s, { type: 'useAttemptAbility', id: strength, index: 0, targetId: shankar, gains: ['every'] });
    expect(skillsGained(used, shankar)).toEqual(['Archaeology', 'Biology', 'Geology', 'Officer', 'Treachery']);
  });
});

describe('Common Enemy (#2399)', () => {
  const s = deal({
    crew: ['James T. Kirk Original Thinker', 'Kruge Instinctive Commander', 'Kulan Militia Soldier'],
    hand: ['Common Enemy'],
  });
  const kirk = inPlay(s, 'James T. Kirk Original Thinker').id;
  const common = find(s.table.hand, 'Common Enemy').id;
  const affiliations = new Set(
    (crewOf(s).crew ?? []).filter((c) => c.card?.type === 'personnel').map((c) => String(c.card?.affiliation).toLowerCase()),
  ).size;

  it('is offered for each personnel facing the dilemma', () => {
    expect(offersOf(s, 'Common Enemy').map((o) => o.targetId)).toContain(kirk);
  });

  it('adds +1 for each different affiliation present, until the end of this mission attempt', () => {
    expect(affiliations).toBeGreaterThanOrEqual(3);
    const before = attribute(s, kirk, 'integrity');
    const used = run(s, { type: 'useAttemptAbility', id: common, index: 0, targetId: kirk });
    expect(attribute(used, kirk, 'integrity')).toBe(before + Math.min(affiliations, 8));
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBeUndefined();
    expect(logEntryText(used.log.at(-1)!)).toBe(
      `Common Enemy: played it, made James T. Kirk Original Thinker attributes +${affiliations} until the end of this mission attempt`,
    );
    // It outlasts the dilemma, and ends with the attempt.
    const after = resolve(used);
    expect(attribute(after, kirk, 'integrity')).toBe(before + affiliations);
    expect(attribute({ ...after, table: tableReducer(after.table, { type: 'endAttempt' }) }, kirk, 'integrity')).toBe(before);
  });
});

describe('Relative Dimensions (#2399)', () => {
  const s = deal({ crew: ['Callaghan'], hand: ['Relative Dimensions'] });
  const callaghan = inPlay(s, 'Callaghan').id;
  const relative = find(s.table.hand, 'Relative Dimensions').id;
  const shields = shipAttributesOnTable(s.table, crewOf(s), true).shields;

  it('is offered for the [SF] Engineer at a space mission, while the hand holds another card to discard', () => {
    expect(offersOf(s, 'Relative Dimensions').map((o) => o.targetId)).toEqual([callaghan]);
  });

  it("discards a card, and adds the ship's Shields to his attributes until the end of the mission attempt", () => {
    const other = s.table.hand.find((c) => c.id !== relative)!.id;
    const before = attribute(s, callaghan, 'cunning');
    const used = run(s, { type: 'useAttemptAbility', id: relative, index: 0, targetId: callaghan, ids: [other] });
    expect(shields).toBeGreaterThan(0);
    expect(attribute(used, callaghan, 'cunning')).toBe(before + shields);
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([relative, other]));
    // It passes through the resolving zone in the action of its use (#2595), and leaves nothing there.
    expect(used.table.resolving).toEqual([]);
    expect(used.table.effect?.resolving).toBeUndefined();
    expect(attribute(resolve(used), callaghan, 'cunning')).toBe(before + shields);
  });
});

describe('Stricken Dumb (#2399)', () => {
  const s = deal({ crew: ['Saavik Protegee'], hand: ['Stricken Dumb'] });
  const saavik = inPlay(s, 'Saavik Protegee').id;
  const stricken = find(s.table.hand, 'Stricken Dumb').id;

  it('discards a card, and makes the personnel lose all skills until the end of that dilemma', () => {
    const other = s.table.hand.find((c) => c.id !== stricken)!.id;
    const used = run(s, { type: 'useAttemptAbility', id: stricken, index: 0, targetId: saavik, ids: [other] });
    expect(timedSkillLossOf(tableReadOf(used.table).view, saavik)).toBe(true);
    expect(used.table.attempt?.timed?.[0]).toMatchObject({ targetId: saavik, losesSkills: true, untilDilemma: s.table.dilemmaStack[0].id });
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^Stricken Dumb: played it, discarded .+, made Saavik Protegee lose all skills until the end of Bynars' Password$/,
    );
    // The bot reads her with no skill while it lasts, with the card text on (Apply card text to attributes).
    const row = pileTableInputOf(used.table, used.table.attempt!.missionIndex, used.table.attempt!.shipId, true).cards.find(
      (c) => c.id === saavik,
    )!.card;
    expect(row?.skills).toBe('');
    const after = resolve(used);
    expect(timedSkillLossOf(tableReadOf(after.table).view, saavik)).toBe(false);
  });
});
