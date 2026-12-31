import { initialTableState, CardInstance, TableState, MISSION_SLOTS } from '../../../app/decks/practice/tableReducer';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { resolveStageOf } from '../../../app/decks/practice/game/pending';
import { GameState, initialGameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { resolveModelOf } from '../../../lib/resolveModels';
import { drawPerAffiliationCommanded, isAutomaticInstruction } from '../../../lib/effectSteps';
import { renderHook } from '@testing-library/react';
import { useEffectStages } from '../../../app/decks/practice/useEffectStages';

// Issue #2544, Common Cause: "Count the number of different affiliations among your personnel, then draw that many
// cards. Destroy this event." With invented personnel.

const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, affiliation: string, extra: Partial<CardInstance> = {}) =>
  card(id, { type: 'personnel', name: `invented ${id}`, originalName: `Invented ${id}`, cost: '2', affiliation }, extra);
const ship = (id: string, affiliation: string, crew: CardInstance[]) =>
  card(id, { type: 'ship', name: `invented ${id}`, originalName: `Invented ${id}`, cost: '3', affiliation }, { crew });
const deckCard = (id: string) => card(id, { type: 'event', name: `card ${id}`, originalName: `Card ${id}`, cost: '1' }, { face: 'down' });
const COMMON_CAUSE = card('cc', {
  type: 'event',
  name: 'common cause',
  originalName: 'Common Cause',
  cost: '2',
  gametext: 'Count the number of different affiliations among your personnel, then draw that many cards. Destroy this event.',
});

function table(awayTeam: CardInstance[], crew: CardInstance[] = [], deckSize = 10): TableState {
  return {
    ...initialTableState,
    drawDeck: Array.from({ length: deckSize }, (_, i) => deckCard(`d${i + 1}`)),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? card('m0', { type: 'mission', name: 'invented planet', originalName: 'Invented Planet', missiontype: 'p' }) : null,
      // A Romulan ship: a ship is not a personnel, so its affiliation does not count.
      ships: i === 0 && crew.length ? [ship('sh', 'Romulan', crew)] : [],
      awayTeam: i === 0 ? awayTeam : [],
      underMission: [],
    })),
    // The brig holds the opponent's personnel, which the player does not command.
    brig: [person('prisoner', 'Cardassian')],
  };
}

// The game with Common Cause played from the hand into the resolving zone, as the page dispatches it.
function resolvingGame(t: TableState): GameState {
  const before = { ...t, hand: [...t.hand, COMMON_CAUSE] };
  return gameReducer(initialGameState(before), withShuffleOrders(before, { type: 'move', id: 'cc', to: 'resolving' }, []));
}

const handIds = (s: GameState) => s.table.hand.map((c) => c.id);

describe('Common Cause (#2544)', () => {
  it('models the whole text as one automatic draw of the different affiliations among the personnel the player commands', () => {
    expect(resolveModelOf('Common Cause')?.steps).toEqual([drawPerAffiliationCommanded()]);
    expect(isAutomaticInstruction(drawPerAffiliationCommanded())).toBe(true);
  });

  it('counts each affiliation once, Non-Aligned as one of them, and draws that many cards, then is destroyed', () => {
    const start = resolvingGame(
      table(
        [person('fed1', 'Federation'), person('fed2', 'Federation'), person('na1', 'Non-Aligned'), person('na2', 'Non-Aligned')],
        [person('baj', 'Bajoran')],
      ),
    );
    expect(resolveStageOf(start)?.lead.kind).toBe('draw');
    const done = gameReducer(start, { type: 'effectStep' });
    // Federation, Non-Aligned and Bajoran: three. Not the Romulan ship, not the Cardassian in the brig.
    expect(handIds(done)).toEqual(['d1', 'd2', 'd3']);
    expect(logEntryText(done.log[done.log.length - 1])).toBe('Drew 3 cards (Common Cause), and Common Cause went to the discard pile');
    // "Destroy this event": the discard pile (Types of Cards › Event, p. 4).
    expect(done.table.resolving).toEqual([]);
    expect(done.table.discard.map((c) => c.id)).toContain('cc');
    expect(gameReducer(done, { type: 'undo' }).table).toBe(start.table);
  });

  it('counts a personnel that became another affiliation by its new affiliation only', () => {
    // Printed Klingon, now Federation: "When a card becomes a different affiliation, it loses its previous
    // affiliation" (How the Card Types Fit Together › Affiliations, p. 6).
    const done = gameReducer(
      resolvingGame(table([person('fed', 'Federation'), person('turned', 'Klingon', { keptAffiliation: 'Federation' })])),
      { type: 'effectStep' },
    );
    expect(handIds(done)).toEqual(['d1']);
  });

  it('leaves out a stopped personnel, whose affiliation icon the player cannot use (Glossary › stopped, p. 20)', () => {
    const done = gameReducer(resolvingGame(table([person('fed', 'Federation'), person('kli', 'Klingon', { stopped: true })])), {
      type: 'effectStep',
    });
    expect(handIds(done)).toEqual(['d1']);
  });

  it('draws no card with no personnel, and no more cards than the draw deck holds', () => {
    const none = gameReducer(resolvingGame(table([])), { type: 'effectStep' });
    expect(handIds(none)).toEqual([]);
    expect(none.table.discard.map((c) => c.id)).toContain('cc');
    const short = gameReducer(resolvingGame(table([person('a', 'Bajoran'), person('b', 'Borg'), person('c', 'Ferengi')], [], 2)), {
      type: 'effectStep',
    });
    expect(handIds(short)).toEqual(['d1', 'd2']);
  });

  it('shows the count it draws on the resolving panel', () => {
    // The browser check of #2546 read "Draw 0 cards" on the panel, and then the step drew three.
    const start = resolvingGame(table([person('fed', 'Federation'), person('na', 'Non-Aligned')], [person('baj', 'Bajoran')]));
    const { result } = renderHook(() =>
      useEffectStages({
        table: start.table,
        game: start,
        data: [],
        dispatch: jest.fn(),
        nameCardOptionsOf: () => ({ what: '', titles: [] }),
        setOpenHand: jest.fn(),
      }),
    );
    expect(result.current.resolvingStep).toMatchObject({ step: 'draw', fixed: 3 });
  });
});
