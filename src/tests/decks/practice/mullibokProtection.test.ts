// Issue #2920 (6d-1 of #2809): a standing protection from dilemmas while a table condition holds, which the dilemma bot
// reads as it reads Leap of Faith's timed mark (#2685): it ignores a stop or a kill of the personnel and does not choose
// him to be stopped.
// - Mullibok Gnarled and Battered Old Tree: "When you have ten or more cards in your discard pile, this personnel cannot
//   be killed or stopped by dilemmas."
// - Dukat Pah-Wraith Puppet: "While you have no cards in your discard pile, this personnel is Cunning +4, Strength +4,
//   and cannot be killed by dilemmas."
// The two personnel are their real rows of the card data; every other card is invented.
import { pileTableInputOf } from '../../../app/decks/practice/attempt';
import { initialTableState, MISSION_SLOTS, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pileAttemptOf } from '../../../lib/dilemmaBot/pile/tableAttempt';
import { cardData } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MULLIBOK = 'Mullibok Gnarled and Battered Old Tree';
const DUKAT = 'Dukat Pah-Wraith Puppet';

const card = (id: string, type: string, extra: Record<string, unknown> = {}): CardInstance => ({
  id,
  card: {
    collectorsinfo: id,
    imagefile: id,
    unique: 'n',
    gametext: '',
    cost: '1',
    type,
    name: id,
    originalName: id,
    ...extra,
  } as CardInstance['card'],
  face: 'up',
});
const real = (id: string, name: string): CardInstance => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { id, card: { ...row, count: 1 }, face: 'up' };
};
const person = (id: string) =>
  card(id, 'personnel', { integrity: '5', cunning: '5', strength: '5', skills: 'Physics', affiliation: 'Bajoran', species: 'Bajoran' });
const mission = card('m0', 'mission', { missiontype: 'p', quadrant: 'a', points: '30', affiliation: '', skills: 'Physics' });
const discarded = (n: number, extra: Partial<CardInstance> = {}) =>
  Array.from({ length: n }, (_, i) => ({ ...card(`x${i}`, 'event'), ...extra }));

function table(personnel: CardInstance, discard: CardInstance[]): TableState {
  return {
    ...initialTableState,
    opponent: 'bot',
    discard,
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: i === 0 ? mission : null,
      ships: [],
      awayTeam: i === 0 ? [personnel, person('p1')] : [],
      underMission: [],
    })),
  };
}
const flagsOf = (t: TableState, id: string) => {
  const c = pileTableInputOf(t, 0).cards.find((x) => x.id === id);
  return { stop: !!c?.cannotBeStopped, kill: !!c?.cannotBeKilled };
};

describe('Mullibok Gnarled and Battered Old Tree (#2920)', () => {
  it('cannot be stopped or killed by dilemmas while the discard pile holds ten cards or more', () => {
    expect(flagsOf(table(real('mul', MULLIBOK), discarded(10)), 'mul')).toEqual({ stop: true, kill: true });
    expect(flagsOf(table(real('mul', MULLIBOK), discarded(12)), 'mul')).toEqual({ stop: true, kill: true });
  });

  it('is unprotected with nine cards, and a card removed from the game is not in the discard pile', () => {
    expect(flagsOf(table(real('mul', MULLIBOK), discarded(9)), 'mul')).toEqual({ stop: false, kill: false });
    const nine = [...discarded(9), { ...card('gone', 'event'), removedFromGame: true }];
    expect(flagsOf(table(real('mul', MULLIBOK), nine), 'mul')).toEqual({ stop: false, kill: false });
  });

  it('protects only himself', () => {
    expect(flagsOf(table(real('mul', MULLIBOK), discarded(10)), 'p1')).toEqual({ stop: false, kill: false });
  });

  it("is a personnel the bot's attempt cannot stop or kill", () => {
    const { attempt } = pileAttemptOf(pileTableInputOf(table(real('mul', MULLIBOK), discarded(10)), 0));
    const mullibok = attempt.personnel.find((p) => p.name.toLowerCase().startsWith('mullibok'));
    expect(mullibok).toEqual(expect.objectContaining({ cannotBeStopped: true, cannotBeKilled: true }));
  });
});

describe('Dukat Pah-Wraith Puppet (#2920)', () => {
  it('cannot be killed by dilemmas while the discard pile is empty, and can be stopped', () => {
    expect(flagsOf(table(real('duk', DUKAT), []), 'duk')).toEqual({ stop: false, kill: true });
    expect(flagsOf(table(real('duk', DUKAT), discarded(1)), 'duk')).toEqual({ stop: false, kill: false });
  });
});
