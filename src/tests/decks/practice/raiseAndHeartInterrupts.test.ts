// Issue #2645 (part 19c of #2361): two interrupts of the hand that reveal the top of an opponent's dilemma pile, the
// bot's in a bot game. A reveal moves no card: "If you are not told where to place the card afterward, return it to
// where it came from." (Rulebook v4, Glossary › reveal, p. 19)
// - And Raise You: "To play this interrupt, you must command three [Voy] personnel. When your personnel begin a mission
//   attempt, make an opponent reveal the top three cards of his or her dilemma pile. Then replace those dilemmas in the
//   same order. You may then make that opponent shuffle his or her dilemma pile." Step 1.b of the attempt (Glossary ›
//   attempting missions, p. 16).
// - Where My Heart Will Take Me: "When your [SF] ship moves from [HQ] Earth to a non-Region: Sector 001 mission, reveal
//   the top card of an opponent's dilemma pile." The Move a Ship order (2. Execute Orders › Order – Move a Ship, p. 10).
// The interrupts are the published cards; every other card is invented.
import { readFileSync } from 'fs';
import { join } from 'path';
import { cardTitleOf } from '../../../lib/cardTitle';
import { cardDefinitionOf } from '../../../lib/cards';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { pendingTriggerOf } from '../../../app/decks/practice/game/pending';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { ruleWarningsOf } from '../../../app/decks/practice/playRules';
import {
  initialTableState,
  MISSION_SLOTS,
  type CardInstance,
  type TableAction,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { botStartSplits, pendingTriggersOf } from '../../../app/decks/practice/triggers';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const data = (() => {
  const [head, ...rows] = readFileSync(join(process.cwd(), 'public', 'cards_with_processed_columns.txt'), 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')));
  return rows.map((r) => {
    const row: Record<string, string> = Object.fromEntries(head.map((h, i) => [h.toLowerCase(), (r[i] ?? '').toLowerCase()]));
    row.originalName = r[head.indexOf('Name')];
    return row;
  });
})();
const rowOf = (title: string) => {
  const row = data.find((r) => cardTitleOf(r.originalName) === title);
  if (!row) throw new Error(`no card ${title}`);
  return row;
};
const real = (id: string, title: string): CardInstance => ({ id, card: rowOf(title) as unknown as CardInstance['card'], face: 'up' });
const card = (id: string, row: Record<string, unknown>, extra: Partial<CardInstance> = {}): CardInstance => ({
  id,
  card: { collectorsinfo: id, imagefile: id, unique: 'n', cost: '1', gametext: '', ...row } as CardInstance['card'],
  face: 'up',
  ...extra,
});
const person = (id: string, icons = '') =>
  card(id, {
    type: 'personnel',
    name: `invented ${id}`,
    originalName: `Invented ${id}`,
    affiliation: 'starfleet',
    skills: 'Diplomacy',
    icons,
  });
const dilemma = (id: string) =>
  card(id, {
    type: 'dilemma',
    name: `snare ${id}`,
    originalName: `Snare ${id}`,
    dilemmatype: 'p',
    gametext: 'Randomly select a personnel.',
  });
const mission = (id: string, name: string, missiontype: string, keywords: string, title?: string) =>
  card(id, { type: 'mission', name: name.toLowerCase(), originalName: name, title, missiontype, quadrant: 'a', keywords, span: '2' });
const ship = (id: string, affiliation: string, crew: CardInstance[] = []) =>
  card(id, { type: 'ship', name: `ship ${id}`, originalName: `Ship ${id}`, cost: '3', range: '9', affiliation }, { crew });

const ROCK = mission('rock', 'Far Rock', 'p', '');
const PILE = ['d1', 'd2', 'd3', 'd4', 'd5'];

function table(slots: Partial<TableState['missions'][number]>[], more: Partial<TableState> = {}, missions = [ROCK]): TableState {
  return {
    ...initialTableState,
    segment: 'orders',
    drawDeck: ['c1', 'c2', 'c3'].map((id) => card(id, { type: 'event', name: id, originalName: id }, { face: 'down' })),
    dilemmaPile: PILE.map((id) => ({ ...dilemma(id), face: 'down' as const })),
    missions: Array.from({ length: MISSION_SLOTS }, (_, i) => ({
      mission: missions[i] ?? null,
      ships: [],
      awayTeam: [],
      underMission: [],
      ...slots[i],
    })),
    ...more,
  };
}
const send = (game: GameState, action: GameAction): GameState => gameReducer(game, withShuffleOrders(game.table, action, game.log));
const offerNamed = (game: GameState, name: string) => pendingTriggersOf(game).find((o) => o.name.startsWith(name));
const use = (game: GameState, name: string) => send(game, { type: 'useTrigger', target: offerNamed(game, name)!.target });
const pileIds = (game: GameState) => game.table.dilemmaPile.map((c) => c.id);
const pileShuffles = (game: GameState) =>
  gameEventsOf(game.log.at(-1)!, game.table, game.log.at(-2)).filter((e) => e.kind === 'shuffled' && e.pile === 'dilemmaPile');

describe('And Raise You (#2645)', () => {
  const raise = () => real('ary', 'And Raise You');
  const voy = (n: number) => Array.from({ length: n }, (_, i) => person(`v${i}`, '[Voy]'));
  const begin: Extract<TableAction, { type: 'startAttempt' }> = {
    type: 'startAttempt',
    missionIndex: 0,
    personnel: 3,
    subtract: 0,
    botDraw: 3,
    botSpend: 3,
  };
  // A bot game's Start, split so the 1.b offers come before the bot draws.
  const started = (awayTeam = voy(3), bot = true) => {
    const game = initialGameState(table([{ awayTeam }], { hand: [raise()], ...(bot ? { opponent: 'bot' as const } : {}) }));
    return bot
      ? send(game, { ...begin, personnel: awayTeam.length, botSplit: true })
      : send(game, { ...begin, personnel: awayTeam.length });
  };

  it('quotes its play requirement and its trigger; the rule check warns on a play with two [Voy] personnel', () => {
    const def = cardDefinitionOf('And Raise You')!;
    expect(def.abilities.map((a) => a.model?.concern ?? null)).toEqual(['modifier', 'trigger']);
    expect(def.abilities.map((a) => a.clause.toLowerCase()).join(' ')).toBe(rowOf('And Raise You').gametext);
    const warningsWith = (awayTeam: CardInstance[]) => {
      const t = table([{ awayTeam }], { hand: [raise()] });
      return ruleWarningsOf(t, t.hand[0], 'core', true).filter((w) => w.rule === 'playRequirement');
    };
    expect(warningsWith(voy(3))).toEqual([]);
    expect(warningsWith(voy(2))).toEqual([
      { rule: 'playRequirement', title: 'And Raise You', condition: 'you must command three [Voy] personnel' },
    ]);
  });

  it("splits the bot's Start and is offered from the hand at 1.b with three [Voy] personnel", () => {
    const game = initialGameState(table([{ awayTeam: voy(3) }], { hand: [raise()], opponent: 'bot' }));
    expect(botStartSplits(game, begin)).toBe(true);
    const offer = offerNamed(started(), 'And Raise You');
    expect(offer?.event.kind).toBe('attemptStarted');
    expect(offer?.row.may).toBe(true);
  });

  it('reveals the top three and leaves them in the same order, then offers the shuffle, which the player may decline', () => {
    const game = started();
    // The reveal waits for the player, whose panel shows the three cards before the choice of the shuffle.
    const shown = use(game, 'And Raise You');
    expect(pendingTriggerOf(shown)?.stage.lead).toEqual({ kind: 'reveal', of: { kind: 'dilemmaPileTop', count: 3 } });
    // The reveal moves no card; the shuffle waits as a stage of its own.
    const taken = send(shown, { type: 'effectStep' });
    expect(pileIds(taken)).toEqual(PILE);
    expect(pendingTriggerOf(taken)?.stage.lead).toEqual({ kind: 'shuffle', pile: 'dilemmaPile', may: true });
    expect(logEntryText(taken.log.at(-1)!)).toContain(
      "revealed Snare d1, Snare d2 and Snare d3, left them on top of the bot's dilemma pile in the same order",
    );
    expect(pileShuffles(taken)).toEqual([]);
    const declined = send(taken, { type: 'effectSkip' });
    expect(pendingTriggerOf(declined)).toBeNull();
    expect(pileIds(declined)).toEqual(PILE);
    expect(declined.table.discard.map((c) => c.id)).toEqual(['ary']);
    expect(pileShuffles(declined)).toEqual([]);
  });

  it('shuffles the pile when the player chooses to, in the order the action carries', () => {
    const taken = send(use(started(), 'And Raise You'), { type: 'effectStep' });
    const order = ['d5', 'd4', 'd3', 'd2', 'd1'];
    const shuffled = send(taken, { type: 'effectStep', order } as GameAction);
    expect(pendingTriggerOf(shuffled)).toBeNull();
    expect(pileIds(shuffled)).toEqual(order);
    expect(pileShuffles(shuffled).length).toBe(1);
    expect(logEntryText(shuffled.log.at(-1)!)).toContain('shuffled the dilemma pile');
    // Undo takes the shuffle back; the pile is in its revealed order again.
    expect(pileIds(send(shuffled, { type: 'undo' } as GameAction))).toEqual(PILE);
  });

  it('is not offered with two [Voy] personnel, nor in a solo game', () => {
    expect(offerNamed(started([...voy(2), person('x')]), 'And Raise You')).toBeUndefined();
    expect(offerNamed(started(voy(3), false), 'And Raise You')).toBeUndefined();
  });
});

describe('Where My Heart Will Take Me (#2645)', () => {
  const heart = () => real('heart', 'Where My Heart Will Take Me');
  // The card data's title column names the card title: "Earth".
  const EARTH = mission('earth', 'Earth Home of Starfleet Command', 'h', 'Region: Sector 001.', 'earth');
  const OTHER_HQ = mission('hq2', 'Invented Base', 'h', '');
  const DEEP = mission('deep', 'Invented Deep', 's', 'Region: Badlands.');
  const LUNA = mission('luna', 'Invented Luna', 's', 'Region: Sector 001.');
  // A ship at slot 0, moved to slot 1.
  const moved = (from: CardInstance, to: CardInstance, affiliation = 'starfleet', bot = true) => {
    const game = initialGameState(
      table([{ ships: [ship('s1', affiliation, [person('crew')])] }], { hand: [heart()], ...(bot ? { opponent: 'bot' as const } : {}) }, [
        from,
        to,
      ]),
    );
    return send(game, { type: 'move', id: 's1', to: { zone: 'shipRow', missionIndex: 1 } });
  };

  it('quotes its game text', () => {
    const def = cardDefinitionOf('Where My Heart Will Take Me')!;
    expect(def.abilities.map((a) => a.model?.concern ?? null)).toEqual(['trigger']);
    expect(def.abilities[0].clause.toLowerCase()).toBe(rowOf('Where My Heart Will Take Me').gametext);
  });

  it('is offered from the hand when an [SF] ship moves from [HQ] Earth to a non-Sector 001 mission, and reveals the top card', () => {
    const game = moved(EARTH, DEEP);
    const offer = offerNamed(game, 'Where My Heart Will Take Me');
    expect(offer?.event.kind).toBe('shipMoved');
    expect(offer?.row.may).toBe(true);
    // The panel shows the card until the player goes on.
    const shown = use(game, 'Where My Heart Will Take Me');
    expect(pendingTriggerOf(shown)?.stage.lead.kind).toBe('reveal');
    const used = send(shown, { type: 'effectStep' });
    expect(pendingTriggerOf(used)).toBeNull();
    expect(pileIds(used)).toEqual(PILE);
    expect(used.table.discard.map((c) => c.id)).toEqual(['heart']);
    expect(logEntryText(used.log.at(-1)!)).toContain("revealed Snare d1, left it on top of the bot's dilemma pile");
    expect(pileShuffles(used)).toEqual([]);
  });

  it('is not offered for a non-[SF] ship, a move from another mission, a move to a Sector 001 mission, or in a solo game', () => {
    expect(offerNamed(moved(EARTH, DEEP, 'federation'), 'Where My Heart')).toBeUndefined();
    expect(offerNamed(moved(OTHER_HQ, DEEP), 'Where My Heart')).toBeUndefined();
    expect(offerNamed(moved(EARTH, LUNA), 'Where My Heart')).toBeUndefined();
    expect(offerNamed(moved(EARTH, DEEP, 'starfleet', false), 'Where My Heart')).toBeUndefined();
  });
});
