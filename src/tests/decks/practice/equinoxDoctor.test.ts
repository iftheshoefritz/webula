// Issue #2957: Equinox Doctor Unethical Medical Hologram prevents a loss of command for 5 points.
//
// Equinox Doctor (20V018): "When you are about to lose command of your [Voy] Treachery personnel present, you may lose
// 5 points to prevent that." On ?fixture=bot-space-seed-nanoprobes, with the Doctor in the place of the Nanoprobes and
// the two personnel Space Seed takes made [Voy] Treachery. "If a card is on a planet, it is present with any other
// personnel and equipment on the same planet." (Other Important Rules › Present, p. 13)
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { aboutToEventOf } from '../../../app/decks/practice/game/events/dilemmaFacing';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import type { CardInstance } from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, preventableSubjectsOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const DOCTOR = 'Equinox Doctor Unethical Medical Hologram';
const TEXT = 'When you are about to lose command of your [Voy] Treachery personnel present, you may lose 5 points to prevent that.';
const NANOPROBES = 'Borg Nanoprobes';

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const offerOf = (s: GameState): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === DOCTOR);
const taken = (s: GameState): string[] => {
  const e = aboutToEventOf(s.table);
  return e?.kind === 'aboutTo' && e.op === 'takeCommand' ? e.cards.map((c) => c.id!) : [];
};
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved; i++) game = run(game, botResolveStepOf(game)!.press);
  return game;
};

// Space Seed's take of command pending at Moab IV, the Nanoprobes of the fixture replaced by the Doctor, and the two
// taken personnel made `voy` [Voy] Treachery ones, by their printed icons and skills.
const deal = ({ voy = true, doctorAt = 0, score = 10 }: { voy?: boolean; doctorAt?: number; score?: number } = {}): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-space-seed-nanoprobes', true, { hand: [rowNamed(NANOPROBES)] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const s0: GameState = { ...initialGameState(table), log: [flip] };
  const s = run(s0, botResolveStepOf(s0)!.press);
  const ids = taken(s);
  const doctor: CardInstance = { id: 'doctor', card: rowNamed(DOCTOR), face: 'up' };
  // The fixture deals at random, and Harry Kim Remorseful Survivor is a [Voy] Treachery personnel of its own, so without
  // `voy` the taken ones lose their icons.
  const asVoy = (c: CardInstance): CardInstance =>
    ids.includes(c.id)
      ? { ...c, card: { ...c.card, icons: voy ? '[Voy]' : '', skills: voy ? `${c.card?.skills ?? ''} Treachery` : c.card?.skills } }
      : c;
  const missions = s.table.missions.map((m, i) => ({
    ...m,
    awayTeam: [...m.awayTeam.filter((c) => c.card?.originalName !== NANOPROBES).map(asVoy), ...(i === doctorAt ? [doctor] : [])],
  }));
  return { ...s, table: { ...s.table, missions, score } };
};

describe('Equinox Doctor Unethical Medical Hologram (#2957)', () => {
  it('is an optional "prevent" of the table on a take of command, for one personnel, whose cost loses 5 points', () => {
    expect(triggerRowsOf(DOCTOR).find((r) => r.text === TEXT)).toMatchObject({
      source: 'table',
      may: true,
      useCost: [{ kind: 'score', points: -5 }],
      preventsOne: true,
      event: { kind: 'aboutTo', byDilemma: true },
    });
  });

  it('is offered for each [Voy] Treachery personnel present; its use loses 5 points and the bot takes only the other', () => {
    const s = deal();
    const ids = taken(s);
    expect(ids).toHaveLength(2);
    const offer = offerOf(s)!;
    expect(preventableSubjectsOf(offer, s.table)).toEqual(ids);
    const [kept, other] = ids;
    const used = run(s, withShuffleOrders(s.table, { type: 'useTrigger', target: offer.target, ids: [], subject: kept }, s.log));
    expect(used.table.score).toBe(5);
    expect(used.table.attempt?.revealSnapshot?.preventedActions).toEqual([expect.objectContaining({ op: 'takeCommand', ids: [kept] })]);
    const done = pressAll(used);
    expect((done.table.botCommanded ?? []).map((c) => c.id)).toEqual([other]);
    expect(done.table.missions[0].awayTeam.some((c) => c.id === kept)).toBe(true);
  });

  it('is not offered for personnel who are not [Voy] Treachery', () => {
    expect(offerOf(deal({ voy: false }))).toBeUndefined();
  });

  it('is not offered from another mission', () => {
    expect(offerOf(deal({ doctorAt: 1 }))).toBeUndefined();
  });
});
