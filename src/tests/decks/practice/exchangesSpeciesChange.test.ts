// Issue #2921 (6d-2 of #2809): "When this personnel is facing a dilemma, you may …" abilities with a new general piece
// each, offered at the moments of the facing (Execute Orders › Facing Dilemmas, p. 11: "You may use applicable game text
// ('When/While . . . facing a dilemma') only before or after any of these actions").
//
// Akorem Laan Misguided Mystic (58V015): "When this personnel is facing a dilemma, you may discard a Prophet card from
// hand to exchange one of your [Baj] personnel present with your [Baj] personnel at another mission. You may do this
// only once each turn." Glossary › exchange, p. 17: "When one card is exchanged for another, any effects that were about
// to happen to the original card are transferred to the replacement."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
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
