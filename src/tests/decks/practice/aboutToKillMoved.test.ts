// Issue #2880 (part 1 of #2803, batch 4b of #2763): the prevents of a dilemma's pending kill that move the personnel
// out of play, back to the hand or into the deck.
//
// Phlox Damaged Doctor: "When a personnel present is about to be killed by a dilemma, if this personnel is at a Region:
// Delphic Expanse mission, you may return that personnel to his or her owner's hand."
// Elim Garak Plain, Simple Tailor: "When this personnel is about to be killed by a dilemma, you may discard a personnel
// from hand to take this personnel into your hand instead."
// Katherine Pulaski Chief Medical Officer: "When any number of your personnel present are about to be killed by a
// dilemma, you may shuffle each of those personnel into your deck instead."
//
// "Only the word "prevent" will prevent a dilemma effect from occurring in the first place." (Rulebook v4, Glossary ›
// instead, p. 17): a personnel out of play has no kill to undergo, so each is a prevent whose steps move the personnel.
//
// The personnel about to be killed are invented, on Anneli's row; the dilemma is an invented model under a real title,
// as `aboutToKillFromPresent.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import {
  attemptingCards,
  findInstanceAnywhere,
  tableReducer,
  type CardInstance,
  type TableState,
} from '../../../app/decks/practice/tableReducer';
import { aboutToTriggersOf, type TriggerOffer } from '../../../app/decks/practice/triggers';
import { cardDefinitionOf } from '../../../lib/cards';
import { dilemmaList, D } from '../../../lib/dilemmaBot/pile/define';
import type { PlayState } from '../../../lib/dilemmaBot/pile/play';
import { REGISTRY } from '../../../lib/dilemmaBot/pile/registry';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const PHLOX = 'Phlox Damaged Doctor';
const GARAK = 'Elim Garak Plain, Simple Tailor';
const PULASKI = 'Katherine Pulaski Chief Medical Officer';

// "Kill the last personnel." or "Kill the last two personnel."
const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  const u = s.unstopped();
  s.kill([u[u.length - 1]]);
});
const killsTwo = dilemmaList();
killsTwo.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.kill(s.unstopped().slice(-2));
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName.replace(/""/g, '"') === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, originalName: name, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, [DS9], not unique, no keyword).
const invented = (name: string, fields: Record<string, string> = {}) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const COMMON = invented('Invented Common');
const OTHER = invented('Invented Other');
const RECRUIT = invented('Invented Recruit');
const EVENT = { ...invented('Invented Event'), type: 'event' };

// The revealed dilemma with `crew` at the end of the attempting crew, and `hand` the hand. The fixture crew's own
// personnel are moved to the away team at the first mission, another group, so the crew is `crew` alone.
const deal = (model: unknown, crew: object[], hand: object[] = []): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand, core: [] });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(crew.map((c) => (c as { originalName: string }).originalName));
  const moved = crewOf(table)
    .filter((c) => !ours.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  return { ...initialGameState({ ...moved, hand: moved.hand.filter((c) => hand.some((h) => h === c.card)) }), log: [flip] };
};
const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const crewId = (s: GameState, name: string) => idOf(crewOf(s.table), name);
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string, extra: { ids?: string[]; subject?: string } = {}) =>
  dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target, ...extra });
const zoneOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id)?.zone;
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;
// The attempted mission with `keywords`.
const atMission = (s: GameState, keywords: string): GameState => {
  const index = s.table.attempt!.missionIndex;
  const missions = s.table.missions.map((m, i) =>
    i === index && m.mission ? { ...m, mission: { ...m.mission, card: { ...m.mission.card!, keywords } } } : m,
  );
  return { ...s, table: { ...s.table, missions } };
};
const DELPHIC = 'Region: Delphic Expanse.';

describe('the definitions (#2880)', () => {
  it.each([
    [
      PHLOX,
      "When a personnel present is about to be killed by a dilemma, if this personnel is at a Region: Delphic Expanse mission, you may return that personnel to his or her owner's hand.",
      'table',
      { preventsOne: true, useCost: [], steps: [{ kind: 'return', of: { kind: 'eventSubject' } }] },
    ],
    [
      GARAK,
      'When this personnel is about to be killed by a dilemma, you may discard a personnel from hand to take this personnel into your hand instead.',
      'self',
      {
        useCost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ types: ['personnel'] }] } }],
        steps: [{ kind: 'return', of: { kind: 'eventSubject' } }],
      },
    ],
    [
      PULASKI,
      'When any number of your personnel present are about to be killed by a dilemma, you may shuffle each of those personnel into your deck instead.',
      'table',
      {
        preventsEach: true,
        useCost: [],
        steps: [{ kind: 'place', of: { kind: 'selected', of: { kind: 'eventSubject' } }, to: { kind: 'drawDeck' } }, { kind: 'shuffle' }],
      },
    ],
  ])('%s: an optional prevent of a pending kill', (title, text, source, row) => {
    const ability = cardDefinitionOf(title)!.abilities.find((a) => a.clause === text)!;
    expect(ability).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title).find((r) => r.text === text)).toMatchObject({
      source,
      may: true,
      event: { kind: 'aboutTo', byDilemma: true },
      ...row,
    });
  });
});

describe('Phlox Damaged Doctor (#2880)', () => {
  it("returns the personnel present to the owner's hand at a Delphic Expanse mission, which prevents the kill", () => {
    const s = atMission(deal(kills.models[0], [rowNamed(PHLOX), COMMON]), DELPHIC);
    const subject = crewId(s, COMMON.originalName);
    const used = take(s, PHLOX);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [subject] })]);
    expect(zoneOf(used, subject)).toBe('hand');
    const done = pressAll(used);
    expect(zoneOf(done, subject)).toBe('hand');
    expect(done.table.discard.map((c) => c.id)).not.toContain(subject);
  });

  it('is not offered at a mission of another region, or with him elsewhere', () => {
    expect(offerOf(deal(kills.models[0], [rowNamed(PHLOX), COMMON]), PHLOX)).toBeUndefined();
    expect(offerOf(atMission(deal(kills.models[0], [rowNamed(PHLOX), COMMON]), 'Region: Bajor System.'), PHLOX)).toBeUndefined();
    const s = atMission(deal(kills.models[0], [rowNamed(PHLOX), COMMON]), DELPHIC);
    expect(offerOf(s, PHLOX)).toBeDefined();
    const away = {
      ...s,
      table: tableReducer(s.table, { type: 'move', id: crewId(s, PHLOX), to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
    };
    expect(offerOf(away, PHLOX)).toBeUndefined();
  });
});

describe('Elim Garak Plain, Simple Tailor (#2880)', () => {
  it('discards a personnel from hand to take him into the hand instead of his kill', () => {
    const s = deal(kills.models[0], [COMMON, rowNamed(GARAK)], [RECRUIT]);
    const [garak, card] = [crewId(s, GARAK), idOf(s.table.hand, RECRUIT.originalName)];
    const used = take(s, GARAK, { ids: [card] });
    expect(zoneOf(used, card)).toBe('discard');
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: [garak] })]);
    expect(zoneOf(used, garak)).toBe('hand');
    expect(zoneOf(pressAll(used), garak)).toBe('hand');
  });

  it('is not offered with no personnel in hand, or for another personnel', () => {
    const events = deal(kills.models[0], [COMMON, rowNamed(GARAK)], [EVENT]);
    expect(events.table.hand.map((c) => c.card?.originalName)).toEqual([EVENT.originalName]);
    expect(offerOf(events, GARAK)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [rowNamed(GARAK), COMMON], [RECRUIT]), GARAK)).toBeUndefined();
  });
});

describe('Katherine Pulaski Chief Medical Officer (#2880)', () => {
  it('shuffles each personnel present about to be killed into the deck instead', () => {
    const s = deal(killsTwo.models[0], [rowNamed(PULASKI), COMMON, OTHER]);
    const ids = [crewId(s, COMMON.originalName), crewId(s, OTHER.originalName)];
    const deck = s.table.drawDeck.length;
    const used = take(s, PULASKI);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'kill', ids: expect.arrayContaining(ids) })]);
    for (const id of ids) expect(zoneOf(used, id)).toBe('drawDeck');
    expect(used.table.drawDeck).toHaveLength(deck + 2);
    const done = pressAll(used);
    for (const id of ids) expect(zoneOf(done, id)).toBe('drawDeck');
    expect(crewOf(done.table).map((c) => c.id)).toContain(crewId(s, PULASKI));
  });

  it('is not offered with her elsewhere', () => {
    const s = deal(kills.models[0], [rowNamed(PULASKI), COMMON]);
    expect(offerOf(s, PULASKI)).toBeDefined();
    const away = {
      ...s,
      table: tableReducer(s.table, {
        type: 'move',
        id: crewId(s, PULASKI),
        to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' },
      }),
    };
    expect(offerOf(away, PULASKI)).toBeUndefined();
  });
});
