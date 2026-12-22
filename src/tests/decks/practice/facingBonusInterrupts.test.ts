// Issue #2599 (batch 10 of #2361): the interrupts that, while your personnel is facing a dilemma, add a bonus counted
// from a cost, until the end of the dilemma or of the attempt, or replace one skill of the dilemma's requirements. Each
// is an attempt ability of the hand (`source: 'hand'`), offered on the revealed dilemma, and its use plays it to the
// discard pile: "An interrupt is a card representing an important occurrence, which you destroy (place in your discard
// pile) after you play it." (Types of Cards › Interrupt, p. 5). The "(When/While) . . . (face/facing) . . . dilemma"
// triggers "may be used at any time until the end of step 4.a" (Glossary › attempting missions, 3.h, p. 16).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance, type TableAction, type TableState } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { costPickCount, costStepWords } from '../../../lib/costSteps';
import { attributeOf } from '../../../lib/modifiers';
import { missions } from '../../../lib/tableView';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password, cost 3, revealed at Bilana System, span 3, a space mission) with the cards of
// a test at the end of the crew, the core, the hand and the discard pile.
const deal = (cards: { crew?: string[]; core?: string[]; hand?: string[]; discard?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.core ? { core: rowsOf(...cards.core) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.discard ? { discard: rowsOf(...cards.discard) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) =>
  s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!.crew ?? [];
const inCrew = (s: GameState, name: string) => find(crewOf(s), name);
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const attribute = (s: GameState, id: string, q: 'integrity' | 'cunning' | 'strength') =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), q);
const preview = (s: GameState) => {
  const r = botResolveOf(s.table);
  return r.resolvable ? r.preview : `no Resolve: ${r.reason}`;
};
// The dilemma resolved as the bot plays it, which ends a change "until the end of that dilemma".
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
// The attempted mission's printed span set to `span`, for Perilous Proposal's "a mission with span 4 or more".
const withSpan = (s: GameState, span: number): GameState => {
  const i = s.table.attempt!.missionIndex;
  const table: TableState = {
    ...s.table,
    missions: s.table.missions.map((slot, j) =>
      j === i && slot.mission ? { ...slot, mission: { ...slot.mission, card: { ...slot.mission.card, span: String(span) } } } : slot,
    ),
  };
  return { ...s, table };
};
const gametextOf = (title: string) => String(cardData.find((r) => r.originalName === title)!.gametext).replace(/""/g, '"');

const TITLES = [
  'Advanced Tactical Training',
  'He Speaks in Shale',
  'Relentless Attacks',
  'Dark Secrets',
  'Perilous Proposal',
  'The Big Picture',
];
const WHILE_TITLES = ['Relentless Attacks', 'Perilous Proposal'];

describe('the rows (#2599)', () => {
  it.each(TITLES)('%s quotes its game text, an interrupt of the hand when facing a dilemma', (title) => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === title)!;
    expect(gametextOf(title)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand' });
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(title)!.abilities[0].opens).toEqual(
      WHILE_TITLES.includes(title) ? { while: 'personnelFacing', during: 'facingDilemma' } : { when: 'dilemma.action' },
    );
  });
});

describe('Advanced Tactical Training (#2599)', () => {
  const s = deal({ crew: ['Santos Squad Leader'], core: ['Diplomatic Overture'], hand: ['Advanced Tactical Training'] });
  const santos = inCrew(s, 'Santos Squad Leader').id;
  const att = find(s.table.hand, 'Advanced Tactical Training').id;
  const overture = find(s.table.core, 'Diplomatic Overture').id;

  it('is offered for a [Fed] personnel with [Maq] alone, while the player commands an event', () => {
    expect(offersOf(s, 'Advanced Tactical Training').map((o) => o.targetId)).toEqual([santos]);
    const noEvent = { ...s, table: { ...s.table, core: [] } };
    expect(offersOf(noEvent, 'Advanced Tactical Training')).toEqual([]);
  });

  it("destroys the event and adds its cost (3) to the personnel's attributes until the end of the attempt", () => {
    const before = attribute(s, santos, 'cunning');
    const use = { type: 'useAttemptAbility' as const, id: att, index: 0, targetId: santos };
    expect(run(s, use)).toBe(s);
    const used = run(s, { ...use, picks: [[overture]] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([att, overture]));
    expect(attribute(used, santos, 'cunning')).toBe(before + 3);
    expect(attribute(used, santos, 'integrity')).toBe(attribute(s, santos, 'integrity') + 3);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBeUndefined();
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^Advanced Tactical Training: played it, destroyed Diplomatic Overture, .*attributes \+3/,
    );
    // The dilemma ends; the bonus lasts to the end of the attempt.
    expect(attribute(resolve(used), santos, 'cunning')).toBe(before + 3);
  });
});

describe('He Speaks in Shale (#2599)', () => {
  const s = deal({ crew: ['Cunningham Assigned to the Galley'], hand: ['He Speaks in Shale'] });
  const cunningham = inCrew(s, 'Cunningham Assigned to the Galley').id;
  const shale = find(s.table.hand, 'He Speaks in Shale').id;

  it('is offered for a [SF] personnel alone', () => {
    expect(offersOf(s, 'He Speaks in Shale').map((o) => o.targetId)).toEqual([cunningham]);
  });

  it("adds the dilemma's cost (3) to each attribute, until the end of that dilemma", () => {
    const before = attribute(s, cunningham, 'strength');
    const used = run(s, { type: 'useAttemptAbility', id: shale, index: 0, targetId: cunningham });
    expect(used.table.discard.map((c) => c.id)).toContain(shale);
    expect(attribute(used, cunningham, 'strength')).toBe(before + 3);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBe(s.table.dilemmaStack[0].id);
    expect(logEntryText(used.log.at(-1)!)).toMatch(/^He Speaks in Shale: played it, .*attributes \+3/);
    expect(attribute(resolve(used), cunningham, 'strength')).toBe(before);
  });
});

describe('Relentless Attacks (#2599)', () => {
  // The crew holds two [Voy] Treachery personnel already, Revised Janeway Cold-Blooded Killer *VP and Chakotay The
  // Galaxy's Most Wanted; Joe Carey is the third.
  const VOY_TREACHERY = ['Revised Janeway Cold-Blooded Killer *VP', "Chakotay The Galaxy's Most Wanted", 'Joe Carey Next In Line'];
  const RELENTLESS = { crew: ['Joe Carey Next In Line'], hand: ['Relentless Attacks'] };

  it('is offered for a personnel present with three [Voy] Treachery personnel other than itself', () => {
    const s = deal(RELENTLESS);
    const targets = offersOf(s, 'Relentless Attacks').map((o) => o.targetId);
    expect(targets).toContain(inCrew(s, 'Data Lucasian Chair *VP').id);
    // Each of the three is present with only two others.
    for (const name of VOY_TREACHERY) expect(targets).not.toContain(inCrew(s, name).id);
    expect(offersOf(deal({ hand: ['Relentless Attacks'] }), 'Relentless Attacks')).toEqual([]);
  });

  it('discards a card from hand to make that personnel attributes +3 until the end of that dilemma', () => {
    const s = deal(RELENTLESS);
    const relentless = find(s.table.hand, 'Relentless Attacks').id;
    const [offer] = offersOf(s, 'Relentless Attacks');
    const target = offer.targetId!;
    const discarded = s.table.hand.find((c) => c.id !== relentless)!.id;
    const before = attribute(s, target, 'integrity');
    const used = run(s, { type: 'useAttemptAbility', id: relentless, index: 0, targetId: target, picks: [[discarded]] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([relentless, discarded]));
    expect(attribute(used, target, 'integrity')).toBe(before + 3);
    expect(used.table.attempt?.timed?.[0].untilDilemma).toBe(s.table.dilemmaStack[0].id);
  });

  it('is not offered with an empty hand to pay', () => {
    const s = deal(RELENTLESS);
    const relentless = find(s.table.hand, 'Relentless Attacks');
    expect(offersOf({ ...s, table: { ...s.table, hand: [relentless] } }, 'Relentless Attacks')).toEqual([]);
  });
});

describe('Dark Secrets (#2599)', () => {
  const s = deal({
    crew: ['Odo Curzon Odo', 'Yarka Harbinger of the Prophets'],
    hand: ['Dark Secrets'],
    discard: ['Martial Law', 'Diplomatic Overture'],
  });
  const dark = find(s.table.hand, 'Dark Secrets').id;
  const odo = inCrew(s, 'Odo Curzon Odo').id;
  const yarka = inCrew(s, 'Yarka Harbinger of the Prophets').id;
  const discardIds = ['Martial Law', 'Diplomatic Overture'].map((n) => find(s.table.discard, n).id);

  it('is offered while the discard pile holds two cards to remove', () => {
    expect(offersOf(s, 'Dark Secrets').length).toBe(1);
    const one = { ...s, table: { ...s.table, discard: s.table.discard.filter((c) => c.id !== discardIds[0]) } };
    expect(offersOf(one, 'Dark Secrets')).toEqual([]);
    // With no [Baj] personnel facing the dilemma, none.
    expect(offersOf(deal({ hand: ['Dark Secrets'], discard: ['Martial Law', 'Diplomatic Overture'] }), 'Dark Secrets')).toEqual([]);
  });

  it('removes two cards from the game, no more and no fewer, and makes each [Baj] personnel attributes +1', () => {
    const use = { type: 'useAttemptAbility' as const, id: dark, index: 0 };
    expect(run(s, { ...use, picks: [[discardIds[0]]] })).toBe(s);
    const data = inCrew(s, 'Data Lucasian Chair *VP').id;
    const used = run(s, { ...use, picks: [discardIds] });
    for (const id of discardIds) expect(findInstanceAnywhere(used.table, id)!.instance.removedFromGame).toBe(true);
    expect(used.table.discard.map((c) => c.id)).toContain(dark);
    expect(attribute(used, odo, 'cunning')).toBe(attribute(s, odo, 'cunning') + 1);
    expect(attribute(used, yarka, 'cunning')).toBe(attribute(s, yarka, 'cunning') + 1);
    expect(attribute(used, data, 'cunning')).toBe(attribute(s, data, 'cunning'));
    // The dilemma ends the bonus.
    expect(attribute(resolve(used), odo, 'cunning')).toBe(attribute(s, odo, 'cunning'));
  });
});

describe('Perilous Proposal (#2599)', () => {
  const s = deal({ hand: ['Perilous Proposal'] });
  const perilous = find(s.table.hand, 'Perilous Proposal').id;

  it('is offered at a mission with span 4 or more alone', () => {
    expect(offersOf(s, 'Perilous Proposal')).toEqual([]);
    expect(offersOf(withSpan(s, 4), 'Perilous Proposal').length).toBeGreaterThan(0);
  });

  it("replaces Engineer in the dilemma's requirements with 2 Astrometrics, until the end of that dilemma", () => {
    const at4 = withSpan(s, 4);
    const [offer] = offersOf(at4, 'Perilous Proposal');
    const used = run(at4, { type: 'useAttemptAbility', id: perilous, index: 0, targetId: offer.targetId, requirementSkill: 'Engineer' });
    expect(used.table.discard.map((c) => c.id)).toContain(perilous);
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt?.timed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          targetId: top.id,
          untilDilemma: top.id,
          requirement: { skill: 'Engineer', with: 'Astrometrics', level: 2 },
        }),
      ]),
    );
    expect(logEntryText(used.log.at(-1)!)).toBe(
      "Perilous Proposal: played it, replaced Engineer in the requirements of Bynars' Password with 2 Astrometrics",
    );
  });
});

describe('The Big Picture (#2599)', () => {
  // William T. Riker Wistful Admiral, of the crew, is the Admiral.
  const s = deal({ core: ['Martial Law'], hand: ['The Big Picture'] });
  const big = find(s.table.hand, 'The Big Picture').id;
  const law = find(s.table.core, 'Martial Law').id;
  const withoutAdmiral = (g: GameState): GameState => {
    const i = g.table.attempt!.missionIndex;
    const missions = g.table.missions.map((slot, j) =>
      j !== i
        ? slot
        : { ...slot, ships: slot.ships.map((sh) => ({ ...sh, crew: sh.crew?.filter((c) => !/admiral/i.test(String(c.card?.keywords))) })) },
    );
    return { ...g, table: { ...g.table, missions } };
  };

  it('is offered with an Admiral facing the dilemma, while the player commands a Paranoia event', () => {
    expect(offersOf(s, 'The Big Picture').length).toBe(1);
    expect(offersOf(withoutAdmiral(s), 'The Big Picture')).toEqual([]);
    expect(offersOf({ ...s, table: { ...s.table, core: s.table.core.filter((c) => c.id !== law) } }, 'The Big Picture')).toEqual([]);
  });

  it('destroys the Paranoia event and replaces Programming with 2 Treachery, which Revised Janeway meets', () => {
    const [offer] = offersOf(s, 'The Big Picture');
    const use = { type: 'useAttemptAbility' as const, id: big, index: 0, targetId: offer.targetId, requirementSkill: 'Programming' };
    expect(run(s, use)).toBe(s);
    const used = run(s, { ...use, picks: [[law]] });
    expect(used.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([big, law]));
    expect(used.table.attempt?.timed).toEqual(
      expect.arrayContaining([expect.objectContaining({ requirement: { skill: 'Programming', with: 'Treachery', level: 2 } })]),
    );
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /^The Big Picture: played it, destroyed Martial Law, replaced Programming in the requirements/,
    );
    // Bynars' Password's "2 Engineer or … 2 Programming" becomes "2 Engineer or … 2 Treachery": Revised Janeway
    // Cold-Blooded Killer *VP has 2 Treachery.
    expect(preview(s)).toMatch(/^Stops /);
    expect(preview(used)).toBe('No effect');
  });
});

describe('the engine options of #2599', () => {
  it('a remove of the discard pile takes its count of picks, one by default', () => {
    const two = ATTEMPT_ABILITIES.find((a) => a.title === 'Dark Secrets')!.cost![0];
    const one = ATTEMPT_ABILITIES.find((a) => a.title === 'Covenant')!.cost![0];
    expect([costPickCount(two), costPickCount(one)]).toEqual([2, 1]);
    expect(costStepWords(two).task).toBe('Remove 2 × a card in your discard pile from the game');
    expect(costStepWords(one).task).toBe('Remove a [Baj] personnel in your discard pile from the game');
  });

  it('a mission query on the printed span', () => {
    const s = deal({});
    const i = s.table.attempt!.missionIndex;
    const view = tableReadOf(s.table).view;
    expect(missions(view, { index: i, minSpan: 3 }).length).toBe(1);
    expect(missions(view, { index: i, minSpan: 4 })).toEqual([]);
  });
});
