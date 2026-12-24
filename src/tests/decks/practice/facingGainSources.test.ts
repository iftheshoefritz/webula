// Issue #2788 (part a of #2770): "While … facing a dilemma, you may …" abilities whose card is not the one that gains: a
// personnel whose change goes to a personnel present, a ship, or an equipment. Each is an attempt ability opened while
// a personnel faces a dilemma, `{ while: 'personnelFacing', during: 'facingDilemma' }` (Glossary › attempting missions,
// 3.h, p. 16), until the dilemma "is no longer being faced" (Glossary › dilemmas, p. 17). "Present" is Other Important
// Rules › Present, p. 13: "If a card is aboard a ship, it is present with any other personnel and equipment aboard the
// same ship."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { attributeOf, timedSkillsOf } from '../../../lib/modifiers';
import { BOT_TRICORDER_CREW } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, the crew of U.S.S. Relativity facing it) with the
// cards of a test at the end of the crew, the hand, the core and the discard pile.
const deal = (cards: { crew?: string[]; hand?: string[]; core?: string[]; discard?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.core ? { core: rowsOf(...cards.core) } : {}),
    ...(cards.discard ? { discard: rowsOf(...cards.discard) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const shipOf = (s: GameState) => s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
const crewOf = (s: GameState) => shipOf(s).crew ?? [];
const inPlay = (s: GameState, name: string) => find(crewOf(s), name);
const crewPersonnel = (s: GameState) => crewOf(s).filter((c) => c.card?.type === 'personnel' && !c.stopped);
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const targetsOf = (s: GameState, title: string) => offersOf(s, title).map((o) => o.targetId);
const attribute = (s: GameState, id: string) =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), 'integrity');
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const withHand = (s: GameState, hand: CardInstance[]): GameState => ({ ...s, table: { ...s.table, hand } });
const discarded = (s: GameState, id: string) => s.table.discard.some((c) => c.id === id);
/** The dilemma faced moves under the mission: it is no longer faced. */
const passDilemma = (s: GameState) =>
  run(s, {
    type: 'move',
    id: s.table.dilemmaStack[0].id,
    to: { zone: 'missionPile', missionIndex: s.table.attempt!.missionIndex, pile: 'underMission' },
  });

const DVELA = "D'Vela";
const COLUMBIA = 'Columbia The Second Warp Five Ship';
const RIKER = 'William T. Riker Exchange Officer';
const NAOMI = 'Naomi Wildman Obliging Assistant';
const TRICORDER = 'Vulcan Tricorder';
const TROI = "Deanna Troi Par'Mach'kai";
const HUGH = 'Hugh Rogue Borg';
const KASIDY = 'Kasidy Yates Resolute Bride';

describe('the rows (#2788)', () => {
  it.each([DVELA, COLUMBIA, RIKER, NAOMI, TRICORDER, TROI, HUGH, KASIDY])('%s quotes its clause, while facing a dilemma', (title) => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === title)!;
    // Columbia's first sentence, its attributes +1, is another clause.
    if (title === COLUMBIA) expect(gametextOf(title).endsWith(row.text.toLowerCase())).toBe(true);
    else expect(gametextOf(title)).toBe(row.text.toLowerCase());
    expect(row.window).toBe('facingDilemma');
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe("D'Vela (#2788)", () => {
  const dealt = deal({ crew: [DVELA] });
  const s = withHand(dealt, []);
  const dvela = inPlay(s, DVELA).id;
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;
  const christening = s.table.core.find((c) => c.card?.type === 'event')!.id;

  it('is offered with no cards in hand, once for each personnel present, herself too', () => {
    expect(targetsOf(s, DVELA)).toEqual(crewPersonnel(s).map((c) => c.id));
    expect(targetsOf(s, DVELA)).toContain(dvela);
    expect(offersOf(dealt, DVELA)).toEqual([]);
    expect(offersOf({ ...s, table: { ...s.table, core: s.table.core.filter((c) => c.card?.type !== 'event') } }, DVELA)).toEqual([]);
  });

  it('destroys an event to give that personnel a skill of the choice until the end of that dilemma', () => {
    const used = run(s, { type: 'useAttemptAbility', id: dvela, index: 0, targetId: seven, gains: ['Diplomacy'], ids: [christening] });
    expect(discarded(used, christening)).toBe(true);
    expect(skillsGained(used, seven)).toEqual(['Diplomacy']);
    expect(skillsGained(passDilemma(used), seven)).toEqual([]);
  });
});

describe('Columbia The Second Warp Five Ship (#2788)', () => {
  const dealt = deal({ hand: [COLUMBIA] });
  const columbia = find(dealt.table.hand, COLUMBIA);
  // Columbia takes the place of U.S.S. Relativity as the attempting ship, with its crew.
  const s: GameState = {
    ...dealt,
    table: {
      ...dealt.table,
      hand: dealt.table.hand.filter((c) => c.id !== columbia.id),
      missions: dealt.table.missions.map((m) => ({
        ...m,
        ships: m.ships.map((sh) => (sh.id === dealt.table.attempt!.shipId ? { ...sh, card: columbia.card } : sh)),
      })),
    },
  };
  const ship = shipOf(s).id;
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;

  it('is offered only as the attempting ship, once for each personnel aboard', () => {
    expect(offersOf(dealt, COLUMBIA)).toEqual([]);
    expect(targetsOf(s, COLUMBIA)).toEqual(crewPersonnel(s).map((c) => c.id));
    expect(offersOf(s, COLUMBIA)[0].id).toBe(ship);
  });

  it('discards a card to give that personnel Astrometrics or Science until the end of the attempt', () => {
    const card = s.table.hand[0].id;
    const used = run(s, { type: 'useAttemptAbility', id: ship, index: 0, targetId: seven, gains: ['Astrometrics'], ids: [card] });
    expect(discarded(used, card)).toBe(true);
    expect(skillsGained(used, seven)).toEqual(['Astrometrics']);
    expect(skillsGained(passDilemma(used), seven)).toEqual(['Astrometrics']);
    expect(run(s, { type: 'useAttemptAbility', id: ship, index: 0, targetId: seven, gains: ['Biology'], ids: [card] })).toBe(s);
  });
});

describe('William T. Riker Exchange Officer (#2788)', () => {
  const s = deal({ crew: [RIKER, 'Worf Son of Mogh'] });
  const riker = inPlay(s, RIKER).id;

  it('is offered to himself while a Klingon is present', () => {
    expect(targetsOf(s, RIKER)).toEqual([riker]);
    expect(offersOf(deal({ crew: [RIKER] }), RIKER)).toEqual([]);
  });

  it("gains a skill of the Klingon's until the end of the attempt", () => {
    const card = s.table.hand[0].id;
    const used = run(s, { type: 'useAttemptAbility', id: riker, index: 0, targetId: riker, gains: ['skill:Physics'], ids: [card] });
    expect(skillsGained(used, riker)).toEqual(['Physics']);
    expect(skillsGained(passDilemma(used), riker)).toEqual(['Physics']);
  });
});

describe('Naomi Wildman Obliging Assistant (#2788)', () => {
  const s = deal({ crew: [NAOMI] });
  const naomi = inPlay(s, NAOMI).id;
  const seven = inPlay(s, 'Seven of Nine Undercover Operative').id;
  const voyCard = s.table.hand.find((c) => String(c.card?.icons ?? '').includes('[voy]'))!.id;

  it('is offered once for each [Voy] personnel present, herself too', () => {
    expect(targetsOf(s, NAOMI)).toEqual(
      crewPersonnel(s)
        .filter((c) => String(c.card?.icons).includes('[voy]'))
        .map((c) => c.id),
    );
    expect(targetsOf(s, NAOMI)).toContain(naomi);
    expect(
      offersOf(
        withHand(
          s,
          s.table.hand.filter((c) => !String(c.card?.icons ?? '').includes('[voy]')),
        ),
        NAOMI,
      ),
    ).toEqual([]);
  });

  it('gives one level of every skill that personnel has, once each dilemma', () => {
    const used = run(s, { type: 'useAttemptAbility', id: naomi, index: 0, targetId: seven, gains: ['every'], ids: [voyCard] });
    expect(skillsGained(used, seven)).toEqual(['Engineer', 'Physics', 'Programming', 'Science']);
    expect(offersOf(used, NAOMI)).toEqual([]);
    expect(skillsGained(passDilemma(used), seven)).toEqual([]);
  });
});

describe('Vulcan Tricorder (#2788)', () => {
  const s = deal({ crew: [TRICORDER, 'Jonathan Archer Headstrong Captain'] });
  const tricorder = inPlay(s, TRICORDER).id;
  const archer = inPlay(s, 'Jonathan Archer Headstrong Captain').id;

  it('is offered from the equipment present, to each [SF] Leadership personnel present', () => {
    expect(offersOf(s, TRICORDER).map((o) => [o.id, o.targetId])).toEqual([[tricorder, archer]]);
    expect(offersOf(deal({ crew: [TRICORDER] }), TRICORDER)).toEqual([]);
    expect(offersOf(deal({ crew: ['Jonathan Archer Headstrong Captain'], hand: [TRICORDER] }), TRICORDER)).toEqual([]);
  });

  it('discards a card to give Biology, Geology or Science until the end of that dilemma', () => {
    const card = s.table.hand[0].id;
    const used = run(s, { type: 'useAttemptAbility', id: tricorder, index: 0, targetId: archer, gains: ['Geology'], ids: [card] });
    expect(skillsGained(used, archer)).toEqual(['Geology']);
    expect(skillsGained(passDilemma(used), archer)).toEqual([]);
  });
});

describe("Deanna Troi Par'Mach'kai (#2788)", () => {
  const s = deal({ crew: [TROI, 'Tasha Yar Tactical Officer'], core: ['Quantum Incursions'] });
  const troi = inPlay(s, TROI).id;
  const tasha = inPlay(s, 'Tasha Yar Tactical Officer').id;
  const incursions = find(s.table.core, 'Quantum Incursions').id;

  it('is offered for each [AU][TNG] personnel present who costs 3 or more, while she can destroy Quantum Incursions', () => {
    expect(targetsOf(s, TROI)).toEqual([troi, tasha]);
    expect(offersOf(deal({ crew: [TROI] }), TROI)).toEqual([]);
  });

  it('destroys Quantum Incursions to give a skill of the choice until the end of that dilemma', () => {
    const used = run(s, { type: 'useAttemptAbility', id: troi, index: 0, targetId: tasha, gains: ['Medical'], ids: [incursions] });
    expect(discarded(used, incursions)).toBe(true);
    expect(skillsGained(used, tasha)).toEqual(['Medical']);
    expect(skillsGained(passDilemma(used), tasha)).toEqual([]);
  });
});

describe('Hugh Rogue Borg (#2788)', () => {
  const s = deal({ crew: [HUGH, TRICORDER] });
  const hugh = inPlay(s, HUGH).id;
  const tricorder = inPlay(s, TRICORDER).id;

  it('is offered while an equipment is present, not one in the hand', () => {
    expect(targetsOf(s, HUGH)).toEqual([hugh]);
    expect(offersOf(deal({ crew: [HUGH], hand: [TRICORDER] }), HUGH)).toEqual([]);
  });

  it('destroys the equipment to add its cost to his attributes until the end of the turn', () => {
    const before = attribute(s, hugh);
    const used = run(s, { type: 'useAttemptAbility', id: hugh, index: 0, targetId: hugh, ids: [tricorder] });
    expect(discarded(used, tricorder)).toBe(true);
    expect(attribute(used, hugh)).toBe(before + 2);
    expect(attribute(passDilemma(used), hugh)).toBe(before + 2);
  });
});

describe('Kasidy Yates Resolute Bride (#2788)', () => {
  const s = deal({ crew: [KASIDY], hand: ['Spiritual Exploration'], discard: ['Yarka Harbinger of the Prophets'] });
  const kasidy = inPlay(s, KASIDY).id;
  const prophet = find(s.table.hand, 'Spiritual Exploration').id;

  it('is offered with a Prophet card in hand and a [Baj] personnel in the discard pile', () => {
    expect(targetsOf(s, KASIDY)).toEqual([kasidy]);
    expect(offersOf(deal({ crew: [KASIDY], discard: ['Yarka Harbinger of the Prophets'] }), KASIDY)).toEqual([]);
    expect(offersOf(deal({ crew: [KASIDY], hand: ['Spiritual Exploration'] }), KASIDY)).toEqual([]);
  });

  it('gains a skill of that personnel until the end of the attempt', () => {
    const used = run(s, { type: 'useAttemptAbility', id: kasidy, index: 0, targetId: kasidy, gains: ['skill:Physics'], ids: [prophet] });
    expect(discarded(used, prophet)).toBe(true);
    expect(skillsGained(used, kasidy)).toEqual(['Physics']);
    expect(skillsGained(passDilemma(used), kasidy)).toEqual(['Physics']);
  });
});

describe('`?fixture=bot-tricorder` (#2788)', () => {
  it('offers the Tricorder of the crew to Archer on the revealed dilemma', () => {
    const { table } = dealRevealFixtureWithDeck('bot-tricorder', false, { crew: rowsOf(...BOT_TRICORDER_CREW) });
    const s = initialGameState(table);
    expect(offersOf(s, TRICORDER).map((o) => o.targetName)).toEqual(['Jonathan Archer Headstrong Captain']);
  });
});

describe("Keiko O'Brien Pah-Wraith Hostage (#2915)", () => {
  // "When this personnel is facing a dilemma, you may discard a card from hand to make a [Fed][DS9] personnel present
  // gain Anthropology, Exobiology, and Treachery until the end of that dilemma. You may do this only once each turn."
  const KEIKO = "Keiko O'Brien Pah-Wraith Hostage";
  const BANDEE = 'Bandee';
  const s = deal({ crew: [KEIKO, BANDEE] });
  const keiko = inPlay(s, KEIKO).id;
  const bandee = inPlay(s, BANDEE).id;

  it('quotes its clause, while facing a dilemma', () => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === KEIKO)!;
    expect(gametextOf(KEIKO)).toBe(row.text.toLowerCase());
    expect(row.window).toBe('facingDilemma');
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  it('is offered from her to each [Fed][DS9] personnel present, not to the [Baj] Keiko herself', () => {
    expect(offersOf(s, KEIKO).map((o) => [o.id, o.targetId])).toEqual([[keiko, bandee]]);
    expect(offersOf(deal({ crew: [KEIKO] }), KEIKO)).toEqual([]);
    expect(offersOf(deal({ crew: [BANDEE] }), KEIKO)).toEqual([]);
    expect(offersOf(withHand(s, []), KEIKO)).toEqual([]);
  });

  it('discards a card to give all three skills until the end of that dilemma, once each turn', () => {
    const card = s.table.hand[0].id;
    const used = run(s, {
      type: 'useAttemptAbility',
      id: keiko,
      index: 0,
      targetId: bandee,
      gains: ['Anthropology', 'Exobiology', 'Treachery'],
      ids: [card],
    });
    expect(discarded(used, card)).toBe(true);
    expect(skillsGained(used, bandee)).toEqual(['Anthropology', 'Exobiology', 'Treachery']);
    expect(offersOf(used, KEIKO)).toEqual([]);
    expect(skillsGained(passDilemma(used), bandee)).toEqual([]);
  });
});
