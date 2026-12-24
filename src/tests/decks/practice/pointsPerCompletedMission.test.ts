// Issue #2919 (6c-2 of #2808, part of #2765): two [Vid] personnel whose use, "When this personnel is facing a dilemma",
// loses 5 points for each completed mission. Dereth Determined Honatta excludes a [Vid] personnel present from random
// selections until the end of the turn (`excludeChosen` with `until: 'turn'`); Sinaren reduces each attribute requirement
// of the faced dilemma by 2 until it ends. Glossary › selections, p. 19: "When a card is to be chosen by random
// selection, shuffle together all eligible cards …"; Execute Orders › Checking Mission Requirements, p. 12: "You meet an
// attribute requirement by totaling all your personnel remaining in the attempt."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf, faceExcludedOf, faceRequirementChangesOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import type { TableState } from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { changedRequirements } from '../../../lib/dilemmaBot/pile/play';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DERETH = 'Dereth Determined Honatta';
const SINAREN = 'Sinaren';

const CLAUSES: Record<string, string> = {
  [DERETH]:
    'When this personnel is facing a dilemma, if he is an eligible target for a random selection, you may exclude a [Vid] personnel present from random selections until the end of this turn, then lose 5 points for each mission you have completed.',
  [SINAREN]:
    'When this personnel is facing a dilemma, you may reduce each attribute requirement of that dilemma by 2. If you do, lose 5 points for each completed mission you command. You may do this only once each dilemma.',
};

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);
const crewOf = (t: TableState) => t.missions[2].ships[0].crew!.filter((c) => c.card?.type === 'personnel' && !c.stopped);
const idOf = (t: TableState, name: string) => crewOf(t).find((c) => c.card?.originalName === name)!.id;
const offersOf = (s: GameState, name: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(name));
// The missions of slots 0 and 1 completed, and a score of 30.
const withCompleted = (s: GameState, completed: number): GameState => ({
  ...s,
  table: { ...s.table, score: 30, missions: s.table.missions.map((m, i) => (i < completed ? { ...m, completed: true } : m)) },
});
const preview = (s: GameState) => {
  const r = botResolveOf(s.table);
  return r.resolvable ? r.preview : `no Resolve: ${r.reason}`;
};

describe('the rows (#2919)', () => {
  it.each(Object.entries(CLAUSES))(
    '%s quotes its clause in a facing row that then loses 5 points per completed mission',
    (title, clause) => {
      expect(cardDefinitionOf(title)!.abilities.map((a) => [a.clause, a.model?.concern])).toEqual([[clause, 'attemptAbility']]);
      const [row] = attemptAbilitiesOfTitle(title);
      expect(row).toMatchObject({ window: 'facingDilemma', text: clause });
      // Sinaren's "You may do this only once each dilemma."; Dereth prints no limit.
      expect(row.limit).toEqual(title === SINAREN ? { per: 'dilemma', times: 1 } : undefined);
      expect(row.source).toBeUndefined();
      expect(row.steps[1]).toEqual({ kind: 'score', points: -5, perCompletedMission: true });
      expect(row.steps[0]).toEqual(
        title === DERETH
          ? { kind: 'changeSelection', to: 'excludeChosen', until: 'turn' }
          : { kind: 'modify', of: { kind: 'dilemmaRequirementAttributes', attributes: ['Integrity', 'Cunning', 'Strength'] }, amount: -2 },
      );
      expect(attemptAbilityRowValid(row)).toBe(true);
    },
  );
});

describe('Dereth Determined Honatta (#2919)', () => {
  // `?fixture=bot-resolve-becalmed` (Becalmed, "Randomly select three personnel. …", revealed at Bilana System's crew
  // with its roll kept), with Dereth and Sinaren at the end of the crew.
  const deal = (): GameState => {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { crew: rowsOf(DERETH, SINAREN) });
    return initialGameState(table);
  };

  it('offers each [Vid] personnel present, himself too, and no other', () => {
    const s = deal();
    expect(
      offersOf(s, 'Dereth')
        .map((o) => o.targetId)
        .sort(),
    ).toEqual([idOf(s.table, DERETH), idOf(s.table, SINAREN)].sort());
  });

  it('excludes the chosen personnel from random selections until the end of the turn, then loses 5 points per completed mission', () => {
    const s = withCompleted(deal(), 2);
    const sinaren = idOf(s.table, SINAREN);
    const used = run(s, { type: 'useAttemptAbility', id: idOf(s.table, DERETH), index: 0, targetId: sinaren });
    const top = used.table.dilemmaStack[0];
    expect(used.table.turnTimed).toEqual([
      expect.objectContaining({ title: DERETH, targetId: top.id, selection: 'excludeChosen', excluded: sinaren }),
    ]);
    expect(used.table.turnTimed![0].untilDilemma).toBeUndefined();
    expect(used.table.attempt!.revealSnapshot!.picks!.flat()).not.toContain(sinaren);
    // Every dilemma faced this turn leaves him out, not only this one.
    expect(faceExcludedOf(used.table, 'another-dilemma')).toEqual([sinaren]);
    expect(used.table.score).toBe(20);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Dereth Determined Honatta: excluded Sinaren from random selections until the end of this turn, then lost 10 points',
    );
    // A personnel excluded this turn is not offered again.
    expect(offersOf(used, 'Dereth').map((o) => o.targetId)).toEqual([idOf(s.table, DERETH)]);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it('offers nothing more once he is excluded himself: he is no eligible target', () => {
    const s = deal();
    const used = run(s, { type: 'useAttemptAbility', id: idOf(s.table, DERETH), index: 0, targetId: idOf(s.table, DERETH) });
    expect(faceExcludedOf(used.table, used.table.dilemmaStack[0].id)).toEqual([idOf(s.table, DERETH)]);
    expect(offersOf(used, 'Dereth')).toEqual([]);
  });

  it('loses no points with no mission completed', () => {
    const s = withCompleted(deal(), 0);
    const used = run(s, { type: 'useAttemptAbility', id: idOf(s.table, DERETH), index: 0, targetId: idOf(s.table, DERETH) });
    expect(used.table.score).toBe(30);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Dereth Determined Honatta: excluded Dereth Determined Honatta from random selections until the end of this turn',
    );
  });
});

describe('Sinaren (#2919)', () => {
  // `?fixture=bot-ambassadors`: Financial Pitfall, "Unless you have 3 Acquisition or Cunning>35, …", revealed at Bilana
  // System, with a crew of Cunning 34: Sinaren 7, Dereth 7, Opaka 7, Sisko 7 and Bareil 6.
  const CREW = [SINAREN, DERETH, 'Opaka Healer', 'Benjamin Sisko The Emissary of the Prophets', "Bareil Antos Opaka's Protector"];
  const deal = (crew = CREW): GameState => {
    const { table } = dealRevealFixtureWithDeck('bot-ambassadors', false, { crew: rowsOf(...crew), hand: [] });
    return initialGameState(table);
  };

  it('reduces each attribute requirement of the faced dilemma by 2 until it ends, then loses 5 points per completed mission', () => {
    const s = withCompleted(deal(), 1);
    // Cunning 34 and no Acquisition: the dilemma stops them.
    expect(preview(s)).toMatch(/stops all/);
    const [offer] = offersOf(s, SINAREN);
    expect(offer.targetId).toBe(idOf(s.table, SINAREN));
    const used = run(s, { type: 'useAttemptAbility', id: offer.id, index: 0, targetId: offer.targetId });
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ title: SINAREN, targetId: top.id, untilDilemma: top.id, requirement: { reduceAttributes: -2 } }),
    ]);
    expect(faceRequirementChangesOf(used.table, top.id)).toEqual([{ reduceAttributes: -2 }]);
    // Cunning 34 > 33.
    expect(preview(used)).toMatch(/no effect$/i);
    expect(used.table.score).toBe(25);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Sinaren: reduced each attribute requirement of Financial Pitfall by 2, then lost 5 points',
    );
    // Once each dilemma.
    expect(offersOf(used, SINAREN)).toEqual([]);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it("is not offered on a dilemma with no attribute requirement, Bynars' Password", () => {
    const { table } = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(...CREW), hand: [] });
    expect(offersOf(initialGameState(table), SINAREN)).toEqual([]);
  });

  it('changes each attribute requirement of a branch, never below 0, and leaves a branch with none', () => {
    const branch = { skills: [1, 0], attrs: [10, 1, -1] as [number, number, number] };
    const none = { skills: [2, 0], attrs: [-1, -1, -1] as [number, number, number] };
    const [changed, same] = changedRequirements([branch, none] as never, [{ reduceAttributes: -2 }]);
    expect(changed.attrs).toEqual([8, 0, -1]);
    expect(same).toBe(none);
  });
});
