// Issue #2462: two cards that act for the personnel the player commands but does not own (#2449, `ownerOf`).
//
// Borg Queen Perfectionist: "While this personnel is facing a dilemma, each personnel you command but do not own cannot
// be stopped."
// Knowledge and Experience: "To play this interrupt, you must command three [Bor] personnel. When a personnel you
// command but do not own is facing a dilemma, lose 5 points to prevent and overcome that dilemma. Remove this interrupt
// from the game."
//
// "Response actions triggered "when" personnel are "facing a dilemma" can only be used once per dilemma." (Rulebook v4,
// Glossary › actions, p. 15) "If the cost to play a card or perform an action requires the player to lose points and
// that player does not have any points, that card cannot be played or that action cannot be taken." (Glossary › lose
// points, p. 17)
//
// In a solo game nothing gives the player a personnel of the bot's, so the tests mark one by hand. Telepathic Deception,
// revealed at Bilana System, stops every personnel of the crew: "Unless you have Biology, Exobiology, and Security or
// Telepathy and Cunning>28, all your personnel are stopped and this dilemma returns to its owner's dilemma pile."
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { ruleWarningsOf, ruleWarningText } from '../../../app/decks/practice/playRules';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { attemptingCards, findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { revealedPreventionOf, triggerWindowOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cannotBeStoppedOf, grantsStopImmunityOf } from '../../../lib/dilemmaBot/gains';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const QUEEN = 'Borg Queen Perfectionist';
const KNOWLEDGE = 'Knowledge and Experience';
const BORROWED = 'Annexation Drone';
const OWN = 'Requisitions Drone';
const DECEPTION = { title: 'Telepathic Deception', collectorsInfo: '2C024' };

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const withFlip = (table: TableState): GameState => {
  const flip = {
    kind: 'flip',
    cards: [{ name: table.dilemmaStack[0].card!.originalName!, face: 'up' }],
    turn: table.turn,
    segment: table.segment,
  } as never;
  return { ...initialGameState(table), log: [flip] };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const crewOf = (s: GameState) => attemptingCards(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId)!;
const named = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => triggerWindowOf(s)?.offers.find((o) => o.name === name);
const instanceOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.instance;

// Telepathic Deception revealed at Bilana System, `crew` at the end of the crew, and `hand` at the end of the hand. The
// personnel of `botOwned` are the bot's, commanded by the player.
function deal(crew: string[], hand: string[] = [], botOwned: string[] = [BORROWED], score = 10): GameState {
  const s = withFlip(dealRevealFixtureWithDeck(DECEPTION, true, { crew: crew.map(rowNamed), hand: hand.map(rowNamed) }).table);
  const mark = (c: CardInstance): CardInstance =>
    botOwned.includes(String(c.card?.originalName)) ? { ...c, owner: 'bot', commander: 'player' } : c;
  return {
    ...s,
    table: {
      ...s.table,
      score,
      missions: s.table.missions.map((m) => ({ ...m, ships: m.ships.map((sh) => ({ ...sh, crew: (sh.crew ?? []).map(mark) })) })),
    },
  };
}

// The Resolve pressed until the dilemma is resolved.
function resolved(s: GameState): GameState {
  let r = s;
  for (let i = 0; i < 6 && !r.table.attempt?.revealSnapshot?.resolved; i++) r = run(r, botResolveStepOf(r)!.press);
  expect(r.table.attempt?.revealSnapshot?.resolved).toBe(true);
  return r;
}

describe('Borg Queen Perfectionist (#2462)', () => {
  it("grants the stop immunity of her definition to others, and none to herself, Lore's own immunity apart", () => {
    expect(grantsStopImmunityOf({ name: QUEEN })).toBe(true);
    expect(cannotBeStoppedOf({ name: QUEEN })).toBe(false);
    expect(grantsStopImmunityOf({ name: 'Lore The One' })).toBe(false);
    expect(cannotBeStoppedOf({ name: 'Lore The One' })).toBe(true);
  });

  const marked = (s: GameState) => {
    const { attempt, personnelIds } = pileAttemptOf(pileTableInputOf(s.table, s.table.attempt!.missionIndex, s.table.attempt!.shipId));
    return personnelIds.filter((_, k) => attempt.personnel[k].cannotBeStopped).map((id) => instanceOf(s, id!)?.card?.originalName);
  };

  it("marks only the attempting personnel the player commands but does not own, in the bot's attempt", () => {
    expect(marked(deal([QUEEN, BORROWED, OWN]))).toEqual([BORROWED]);
  });

  it('marks none when she is stopped, or absent', () => {
    const s = deal([QUEEN, BORROWED, OWN]);
    const queen = named(crewOf(s), QUEEN).id;
    const stopped = {
      ...s,
      table: {
        ...s.table,
        missions: s.table.missions.map((m) => ({
          ...m,
          ships: m.ships.map((sh) => ({ ...sh, crew: (sh.crew ?? []).map((c) => (c.id === queen ? { ...c, stopped: true } : c)) })),
        })),
      },
    };
    expect(marked(stopped)).toEqual([]);
    expect(marked(deal([BORROWED, OWN]))).toEqual([]);
  });

  it("the bot's Resolve stops the player's own personnel, she included, and not the bot's", () => {
    const s = deal([QUEEN, BORROWED, OWN]);
    const r = resolved(s);
    expect(instanceOf(r, named(crewOf(s), BORROWED).id)?.stopped).toBeFalsy();
    expect(instanceOf(r, named(crewOf(s), OWN).id)?.stopped).toBe(true);
    expect(instanceOf(r, named(crewOf(s), QUEEN).id)?.stopped).toBe(true);
  });

  it('without her, the Resolve stops the bot-owned personnel too', () => {
    const s = deal([BORROWED, OWN]);
    const r = resolved(s);
    expect(instanceOf(r, named(crewOf(s), BORROWED).id)?.stopped).toBe(true);
  });
});

describe('Knowledge and Experience (#2462)', () => {
  const borg = [QUEEN, BORROWED, OWN];

  it('is an optional prevent from the hand that loses 5 points and removes the card from the game', () => {
    expect(triggerRowsOf(KNOWLEDGE)[0]).toMatchObject({
      source: 'hand',
      may: true,
      steps: [],
      event: { kind: 'dilemmaRevealed' },
      useCost: [{ kind: 'score', points: -5 }],
      removeFromGame: true,
    });
  });

  it('is offered when a bot-owned personnel the player commands faces the dilemma', () => {
    expect(offerOf(deal(borg, [KNOWLEDGE]), KNOWLEDGE)?.event).toMatchObject({ kind: 'dilemmaRevealed' });
  });

  it.each([
    [10, 5],
    [3, 0],
  ])('at a score of %i, prevents and overcomes the dilemma, loses min(5, score), and removes the card from the game', (score, after) => {
    const s = deal(borg, [KNOWLEDGE], [BORROWED], score);
    const knowledge = named(s.table.hand, KNOWLEDGE).id;
    const used = run(s, { type: 'useTrigger', target: offerOf(s, KNOWLEDGE)!.target });
    expect(used.table.score).toBe(after);
    expect(used.table.attempt?.revealSnapshot?.preventedBy).toBe(KNOWLEDGE);
    expect(revealedPreventionOf(used)?.by).toBe(KNOWLEDGE);
    expect(instanceOf(used, knowledge)?.removedFromGame).toBe(true);
    // A second offer for the same dilemma is absent.
    expect(offerOf(used, KNOWLEDGE)).toBeUndefined();
    const r = resolved(used);
    expect(r.table.missions[2].underMission.map((c) => c.id)).toContain(s.table.dilemmaStack[0].id);
    for (const c of crewOf(s).filter((c) => c.card?.type === 'personnel')) expect(instanceOf(r, c.id)?.stopped).toBeFalsy();
  });

  it('is not offered at a score of 0, nor with only player-owned personnel facing, nor with fewer than three [Bor]', () => {
    expect(offerOf(deal(borg, [KNOWLEDGE], [BORROWED], 0), KNOWLEDGE)).toBeUndefined();
    expect(offerOf(deal(borg, [KNOWLEDGE], []), KNOWLEDGE)).toBeUndefined();
    expect(offerOf(deal([BORROWED, OWN], [KNOWLEDGE]), KNOWLEDGE)).toBeUndefined();
  });

  it('warns on a play with fewer than three [Bor] personnel', () => {
    const warn = (s: GameState) => {
      const card = named(s.table.hand, KNOWLEDGE);
      return ruleWarningsOf(s.table, card, 'discard', true).map(ruleWarningText);
    };
    expect(warn(deal([BORROWED, OWN], [KNOWLEDGE]))).toEqual([`${KNOWLEDGE}: you must command three [Bor] personnel`]);
    expect(warn(deal(borg, [KNOWLEDGE]))).toEqual([]);
  });
});
