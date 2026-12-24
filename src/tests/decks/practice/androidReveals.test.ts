// Issue #2962 (9a-1 of #2795): three personnel whose ability reveals three Androids from hand to change the personnel
// itself. "While this personnel is attempting a mission" opens from 3.h to 5.a (Rulebook v4, Glossary › attempting
// missions, p. 16); "facing a dilemma" is the facing of 2. Execute Orders › Facing Dilemmas (p. 11). The revealed cards
// stay in the hand: "after you reveal a card, it returns to the location it was revealed from" (Glossary › reveal,
// p. 19). The cards are read from the card data, on `?fixture=bot-drills` (an attempt at Bilana System, with Bynars'
// Password revealed and faced).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { attemptAbilitiesOf, facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { costCandidates } from '../../../app/decks/practice/orders';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { findInstanceAnywhere, type CardInstance } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { costStepWords } from '../../../lib/costSteps';
import { attributeOf, timedSkillsOf } from '../../../lib/modifiers';
import { ONCE_EACH_ATTEMPT, ONCE_EACH_TURN } from '../../../lib/useLimit';
import { BOT_ANDROIDS_CREW } from '../../../lib/practiceDeck';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const B4 = 'B-4 Dangerous Simpleton';
const LAL = 'Lal Beloved';
const SOONG = 'Soong-type Android';
const ANDROIDS = ['Data Commanding Officer', 'Data Pinocchio', 'Lore The One'];

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const deal = (cards: { crew: string[]; hand: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(...cards.crew), hand: rowsOf(...cards.hand) });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) =>
  s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!.crew ?? [];
const inPlay = (s: GameState, name: string) => find(crewOf(s), name).id;
const handIds = (s: GameState, ...names: string[]) => names.map((n) => find(s.table.hand, n).id);
const offersOf = (s: GameState, title: string) => attemptAbilitiesOf(s).filter((o) => o.name.startsWith(title));
const row = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const attribute = (s: GameState, id: string, of: 'integrity' | 'cunning' | 'strength') =>
  attributeOf(tableReadOf(s.table).view, modifierCardOf(findInstanceAnywhere(s.table, id)!.instance), of);
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);

describe('the rows (#2962)', () => {
  it.each([B4, LAL, SOONG])('%s quotes its text, and its cost reveals three Androids from hand', (title) => {
    expect(gametextOf(title)).toBe(row(title).text.toLowerCase());
    expect(attemptAbilityRowValid(row(title))).toBe(true);
    expect(costStepWords(row(title).cost![0])).toEqual({ task: 'Reveal three Androids from your hand', action: 'Reveal' });
  });

  it('opens each in its window, with its limit', () => {
    expect(row(B4)).toMatchObject({ limit: ONCE_EACH_TURN });
    expect(row(B4).window).toBeUndefined();
    expect(row(LAL)).toMatchObject({ limit: ONCE_EACH_TURN });
    expect(row(SOONG)).toMatchObject({ window: 'facingDilemma', limit: ONCE_EACH_ATTEMPT });
  });
});

describe('B-4 Dangerous Simpleton (#2962)', () => {
  const s = deal({ crew: [B4], hand: [...ANDROIDS, 'Saavik Protegee'] });
  const b4 = inPlay(s, B4);
  const androids = handIds(s, ...ANDROIDS);

  it('reveals only Androids', () => {
    expect(offersOf(s, B4).map((o) => o.targetId)).toEqual([b4]);
    expect(costCandidates(s.table, row(B4).cost![0], b4).map((c) => c.id)).toEqual(androids);
  });

  it('is Cunning +7 and gains Intelligence and Treachery until the end of the attempt, once each turn', () => {
    const cunning = attribute(s, b4, 'cunning');
    const used = run(s, { type: 'useAttemptAbility', id: b4, index: 0, targetId: b4, gains: ['Intelligence', 'Treachery'], ids: androids });
    expect(attribute(used, b4, 'cunning')).toBe(cunning + 7);
    expect(skillsGained(used, b4)).toEqual(['Intelligence', 'Treachery']);
    expect(used.table.hand.map((c) => c.id)).toEqual(s.table.hand.map((c) => c.id));
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'B-4 Dangerous Simpleton: revealed Data Commanding Officer, Data Pinocchio and Lore The One from the hand, made itself Cunning +7 and gain Intelligence and Treachery until the end of this mission attempt',
    );
    expect(offersOf(used, B4)).toEqual([]);
    const ended = run(used, { type: 'endAttempt' } as GameAction);
    expect(attribute(ended, b4, 'cunning')).toBe(cunning);
    expect(skillsGained(ended, b4)).toEqual([]);
  });

  it('refuses a reveal of two Androids, or of a card that is no Android', () => {
    expect(
      run(s, {
        type: 'useAttemptAbility',
        id: b4,
        index: 0,
        targetId: b4,
        gains: ['Intelligence', 'Treachery'],
        ids: androids.slice(0, 2),
      }),
    ).toBe(s);
    const saavik = find(s.table.hand, 'Saavik Protegee').id;
    expect(
      run(s, {
        type: 'useAttemptAbility',
        id: b4,
        index: 0,
        targetId: b4,
        gains: ['Intelligence', 'Treachery'],
        ids: [...androids.slice(0, 2), saavik],
      }),
    ).toBe(s);
  });
});

describe('Lal Beloved (#2962)', () => {
  const s = deal({ crew: [LAL], hand: ANDROIDS });
  const lal = inPlay(s, LAL);
  const androids = handIds(s, ...ANDROIDS);

  it('is attributes +4 and gains two skills of the choice until the end of the turn', () => {
    const before = (['integrity', 'cunning', 'strength'] as const).map((a) => attribute(s, lal, a));
    const used = run(s, { type: 'useAttemptAbility', id: lal, index: 0, targetId: lal, gains: ['Diplomacy', 'Law'], ids: androids });
    expect((['integrity', 'cunning', 'strength'] as const).map((a) => attribute(used, lal, a))).toEqual(before.map((n) => n + 4));
    expect(skillsGained(used, lal)).toEqual(['Diplomacy', 'Law']);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Lal Beloved: revealed Data Commanding Officer, Data Pinocchio and Lore The One from the hand, made itself attributes +4 and gain Diplomacy and Law until the end of the turn; it is killed at the end of this turn',
    );
    expect(offersOf(used, LAL)).toEqual([]);
  });

  // "If you do this, she is killed at the end of this turn": the delayed kill beside the ability, offered in the discard
  // segment, "3. Discard Excess Cards" (p. 13), when she used it this turn. The changes outlast the attempt.
  it('keeps the changes after the attempt, and is killed at the end of the turn', () => {
    const used = run(s, { type: 'useAttemptAbility', id: lal, index: 0, targetId: lal, gains: ['Diplomacy', 'Law'], ids: androids });
    const ended = run(used, { type: 'endAttempt' } as GameAction);
    expect(skillsGained(ended, lal)).toEqual(['Diplomacy', 'Law']);
    expect(pendingTriggersOf(ended).filter((o) => o.row.title === LAL)).toEqual([]);
    const discard = run(ended, { type: 'advanceSegment' });
    expect(discard.table.segment).toBe('discard');
    const offers = pendingTriggersOf(discard).filter((o) => o.row.title === LAL);
    expect(offers.map((o) => o.source?.id)).toEqual([lal]);
    const killed = run(discard, { type: 'useTrigger', target: offers[0].target });
    expect(killed.table.discard.map((c) => c.id)).toContain(lal);
  });

  it('sets up no kill unless she used it', () => {
    const discard = run(s, { type: 'endAttempt' } as GameAction, { type: 'advanceSegment' });
    expect(pendingTriggersOf(discard).filter((o) => o.row.title === LAL)).toEqual([]);
  });
});

describe('Soong-type Android (#2962)', () => {
  const s = deal({ crew: [SOONG], hand: ANDROIDS });
  const soong = inPlay(s, SOONG);
  const androids = handIds(s, ...ANDROIDS);

  it('is offered while it faces a dilemma, and is attributes +4 and gains a skill of the choice until the end of it', () => {
    expect(
      facingDilemmaOffersOf(s)
        .filter((o) => o.name.startsWith(SOONG))
        .map((o) => o.targetId),
    ).toEqual([soong]);
    const integrity = attribute(s, soong, 'integrity');
    const used = run(s, { type: 'useAttemptAbility', id: soong, index: 0, targetId: soong, gains: ['Diplomacy'], ids: androids });
    expect(attribute(used, soong, 'integrity')).toBe(integrity + 4);
    expect(skillsGained(used, soong)).toEqual(['Diplomacy']);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      "Soong-type Android: revealed Data Commanding Officer, Data Pinocchio and Lore The One from the hand, made itself attributes +4 and gain Diplomacy until the end of Bynars' Password",
    );
    expect(offersOf(used, SOONG)).toEqual([]);
    // The dilemma faced moves under the mission: it is no longer faced, and the changes end.
    const passed = run(used, {
      type: 'move',
      id: used.table.dilemmaStack[0].id,
      to: { zone: 'missionPile', missionIndex: used.table.attempt!.missionIndex, pile: 'underMission' },
    });
    expect(attribute(passed, soong, 'integrity')).toBe(integrity);
    expect(skillsGained(passed, soong)).toEqual([]);
  });

  it('is not offered with fewer than three Androids in hand', () => {
    expect(offersOf(deal({ crew: [SOONG], hand: ANDROIDS.slice(0, 2) }), SOONG)).toEqual([]);
  });
});

describe('`?fixture=bot-androids` (#2962)', () => {
  it('offers Lal while the crew attempts the mission, and Soong-type Android on the revealed dilemma', () => {
    const { table } = dealRevealFixtureWithDeck('bot-androids', false, {
      crew: rowsOf(...BOT_ANDROIDS_CREW),
      hand: rowsOf('Data Commanding Officer', 'Data Pinocchio', B4),
    });
    const s = initialGameState(table);
    expect(offersOf(s, LAL).map((o) => o.targetName)).toEqual([LAL]);
    expect(facingDilemmaOffersOf(s).map((o) => o.targetName)).toContain(SOONG);
  });
});
