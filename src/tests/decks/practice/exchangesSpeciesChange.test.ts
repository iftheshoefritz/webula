// Issue #2921 (6d-2 of #2809): "When this personnel is facing a dilemma, you may …" abilities with a new general piece
// each, offered at the moments of the facing (Execute Orders › Facing Dilemmas, p. 11: "You may use applicable game text
// ('When/While . . . facing a dilemma') only before or after any of these actions").
//
// Akorem Laan Misguided Mystic (58V015): "When this personnel is facing a dilemma, you may discard a Prophet card from
// hand to exchange one of your [Baj] personnel present with your [Baj] personnel at another mission. You may do this
// only once each turn." Glossary › exchange, p. 17: "When one card is exchanged for another, any effects that were about
// to happen to the original card are transferred to the replacement."
//
// Rom Professional Soldier (13U089): "When this personnel is facing a dilemma, you may exchange two cards in hand with an
// interrupt beneath your {Ferenginar}. You may do this only once each dilemma."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { ONCE_EACH_TURN, ONCE_PER_DILEMMA } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, the crew of U.S.S. Relativity facing it) with the
// cards of a test at the end of the crew and the hand.
const deal = (cards: { crew?: string[]; hand?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const shipOf = (s: GameState) => s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
const crewOf = (s: GameState) => shipOf(s).crew ?? [];
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;

const AKOREM = 'Akorem Laan Misguided Mystic';
const KIRA = 'Kira Nerys The Intendant';
const TABAN = 'Kira Taban Husband and Father';
const VISION = 'Vision of Violence';

describe('Akorem Laan Misguided Mystic (#2921)', () => {
  it('quotes its clause, once each turn, an exchange of [Baj] personnel', () => {
    const row = rowOf(AKOREM);
    expect(gametextOf(AKOREM)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({
      window: 'facingDilemma',
      limit: ONCE_EACH_TURN,
      steps: [
        {
          kind: 'exchange',
          original: { place: { kind: 'commandedPersonnel', at: 'present' } },
          replacement: { place: { kind: 'commandedPersonnel', at: 'anotherMission' }, pick: 'player' },
          filter: [{ kind: 'affiliation', affiliation: 'bajoran' }],
        },
      ],
    });
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  // Akorem and Kira Nerys in the crew facing the dilemma; Kira Taban moved to an away team at Moab IV, mission 0.
  const dealt = deal({ crew: [AKOREM, KIRA, TABAN], hand: [VISION] });
  const taban = find(crewOf(dealt), TABAN).id;
  const s = run(dealt, { type: 'move', id: taban, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } });
  const akorem = find(crewOf(s), AKOREM).id;
  const kira = find(crewOf(s), KIRA).id;
  const vision = find(s.table.hand, VISION).id;
  const use = (g: GameState, targetId = kira, replacementId = taban) =>
    run(g, { type: 'useAttemptAbility', id: akorem, index: 0, targetId, replacementId, ids: [vision] });

  it('is offered for each [Baj] personnel present while a [Baj] personnel is at another mission and a Prophet card in hand', () => {
    expect(s.table.missions[0].awayTeam.map((c) => c.id)).toContain(taban);
    expect(
      offersOf(s, AKOREM)
        .map((o) => o.targetId)
        .sort(),
    ).toEqual([akorem, kira].sort());
    // None at another mission: Kira Taban still in the crew.
    expect(offersOf(dealt, AKOREM)).toEqual([]);
    // No Prophet card in hand.
    expect(offersOf({ ...s, table: { ...s.table, hand: [] } }, AKOREM)).toEqual([]);
    // A non-[Baj] personnel at another mission is no replacement.
    const other = JSON.parse(JSON.stringify(s));
    findInstanceAnywhere(other.table, taban)!.instance.card!.affiliation = 'Federation';
    expect(offersOf(other, AKOREM)).toEqual([]);
    // A pick of a personnel not at another mission is refused.
    expect(use(s, kira, akorem)).toBe(s);
  });

  it('discards the Prophet card and swaps the two, once each turn; one undo takes it back', () => {
    const index = crewOf(s).findIndex((c) => c.id === kira);
    const used = use(s);
    expect(crewOf(used)[index].id).toBe(taban);
    expect(used.table.missions[0].awayTeam.map((c) => c.id)).toContain(kira);
    expect(used.table.discard.map((c) => c.id)).toContain(vision);
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /Akorem Laan Misguided Mystic: discarded Vision of Violence, exchanged Kira Nerys The Intendant with Kira Taban Husband and Father/,
    );
    // "Once each turn": no second offer, even with another Prophet card.
    expect(offersOf({ ...used, table: { ...used.table, hand: s.table.hand } }, AKOREM)).toEqual([]);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });
});

const ROM = 'Rom Professional Soldier';
const ARREST = 'Arrest Order';
const rowNamed = (name: string) => ({ ...cardData.find((r) => r.originalName === name)!, count: 1 });

describe('Rom Professional Soldier (#2921)', () => {
  it('quotes its clause, once each dilemma, an exchange of two cards in hand for an interrupt beneath Ferenginar', () => {
    const row = rowOf(ROM);
    expect(gametextOf(ROM)).toBe(row.text.toLowerCase());
    expect(row).toMatchObject({
      window: 'facingDilemma',
      limit: ONCE_PER_DILEMMA,
      steps: [
        {
          kind: 'exchange',
          original: { place: { kind: 'hand' }, pick: 'player', count: 2 },
          replacement: { place: { kind: 'beneathMission', title: 'Ferenginar' }, pick: 'player', test: [{ types: ['interrupt'] }] },
        },
      ],
    });
    expect(attemptAbilityRowValid(row)).toBe(true);
  });

  // Rom in the crew facing the dilemma; Ferenginar Financial Hub as the first mission, with an interrupt and a
  // personnel beneath it.
  const dealt = deal({ crew: [ROM], hand: [VISION, KIRA, TABAN] });
  const ferenginar = (beneath: string[]): GameState => ({
    ...dealt,
    table: {
      ...dealt.table,
      missions: dealt.table.missions.map((m, i) =>
        i === 0
          ? {
              ...m,
              mission: { id: 'ferenginar', card: rowNamed('Ferenginar Financial Hub'), face: 'up' },
              underMission: beneath.map((name, j) => ({ id: `beneath-${j}`, card: rowNamed(name), face: 'up' }) as CardInstance),
            }
          : m,
      ),
    },
  });
  const s = ferenginar([ARREST, KIRA]);
  const rom = find(crewOf(s), ROM).id;
  const [vision, kira] = [find(s.table.hand, VISION).id, find(s.table.hand, KIRA).id];
  const use = (g: GameState, handIds = [vision, kira], replacementId = 'beneath-0') =>
    run(g, { type: 'useAttemptAbility', id: rom, index: 0, targetId: rom, replacementId, handIds });

  it('is offered while two cards are in hand and an interrupt is beneath Ferenginar', () => {
    expect(offersOf(s, ROM).map((o) => o.targetId)).toEqual([rom]);
    // No interrupt beneath it: a personnel is no interrupt.
    expect(offersOf(ferenginar([KIRA]), ROM)).toEqual([]);
    // No Ferenginar.
    expect(offersOf(dealt, ROM)).toEqual([]);
    // One card in hand.
    expect(offersOf({ ...s, table: { ...s.table, hand: s.table.hand.slice(0, 1) } }, ROM)).toEqual([]);
    // One card of the hand, the same card twice, a card beneath that is no interrupt: refused.
    expect(use(s, [vision])).toBe(s);
    expect(use(s, [vision, vision])).toBe(s);
    expect(use(s, [vision, kira], 'beneath-1')).toBe(s);
    expect(run(s, { type: 'useAttemptAbility', id: rom, index: 0, targetId: rom, replacementId: 'beneath-0' })).toBe(s);
  });

  it('puts the two cards beneath Ferenginar and the interrupt into the hand, once each dilemma', () => {
    const used = use(s);
    expect(used.table.hand.map((c) => c.id)).toContain('beneath-0');
    expect(used.table.hand.map((c) => c.id)).not.toContain(vision);
    expect(used.table.missions[0].underMission.map((c) => c.id).sort()).toEqual(['beneath-1', kira, vision].sort());
    expect(logEntryText(used.log.at(-1)!)).toMatch(
      /Rom Professional Soldier: exchanged Vision of Violence and Kira Nerys The Intendant in hand with Arrest Order/,
    );
    // "Once each dilemma": no second offer on this dilemma, with another interrupt beneath.
    expect(offersOf(used, ROM)).toEqual([]);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });
});
