// Issue #2868 (part 5b-1 of #2764): a dilemma's pending kill or stop, replaced or prevented by a new cost.
//
// Future Enterprise Displaced Starship: "When your non-Human [SF] personnel at this mission is about to be killed or
// stopped by a dilemma, you may remove that personnel from the game instead."
// Ferengi Computer: "When a [Fer] personnel present is about to be stopped by a dilemma, you may place this equipment
// beneath your {Ferenginar} to prevent that."
//
// "In the case of dilemmas, "prevent" response actions can be taken before or after any action of the dilemma."
// (Rulebook v4, Glossary › actions › Response actions, p. 15) "Only the word "prevent" will prevent a dilemma effect
// from occurring in the first place." (Glossary › instead, p. 17)
//
// The personnel are invented, on Anneli's row; the dilemma is an invented model under a real title, as
// `aboutToKillFromPlay.test.ts` puts one.
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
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

const FUTURE_ENTERPRISE = 'Future Enterprise Displaced Starship';
const FERENGI_COMPUTER = 'Ferengi Computer';
const FERENGINAR = 'Ferenginar Financial Hub';

const TITLE = 'Emergency Surgery';
const FIXTURE = { title: TITLE, collectorsInfo: '67V005' };
const last = (s: PlayState) => {
  const u = s.unstopped();
  return [u[u.length - 1]];
};
const kills = dilemmaList();
kills.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.kill(last(s));
});
const stops = dilemmaList();
stops.dilemma(TITLE, D, 1, 'invented', (s: PlayState) => {
  s.stop(last(s));
});
const real = REGISTRY.get(TITLE)!;
const setModel = (model: unknown) => (REGISTRY as Map<string, unknown>).set(TITLE, model);
afterEach(() => setModel(real));

const rowNamed = (name: string) => {
  const row = cardData.find((r) => r.originalName === name);
  if (!row) throw new Error(`no row ${name}`);
  return { ...row, count: 1 };
};
// An invented personnel on Anneli's row (Bajoran, [DS9], not unique, no keyword).
const invented = (name: string, fields: Record<string, string>) => ({
  ...rowNamed('Anneli'),
  name: name.toLowerCase(),
  title: name.toLowerCase(),
  originalName: name,
  ...fields,
});
const COMMON = invented('Invented Common', { icons: '[Stf]' });
const SF_VULCAN = invented('Invented Vulcan', { affiliation: 'starfleet', species: 'vulcan' });
const SF_HUMAN = invented('Invented Human', { affiliation: 'starfleet', species: 'human' });
const FERENGI = invented('Invented Ferengi', { affiliation: 'ferengi', species: 'ferengi' });

const TEXT = (title: string) => cardDefinitionOf(title)!.abilities[0].clause;

// The revealed dilemma with `crew` at the end of the attempting crew, the last of them its subject, and `hand` after
// the fixture's hand. The fixture crew's own personnel are moved to the away team at the first mission, another group,
// so the crew is `crew` alone.
const deal = (model: unknown, crew: object[], hand: object[] = [], core: object[] = []): GameState => {
  setModel(model);
  const { table } = dealRevealFixtureWithDeck(FIXTURE, true, { crew, hand, core });
  const top = table.dilemmaStack[0];
  const flip = { kind: 'flip', cards: [{ name: top.card!.originalName!, face: 'up' }], turn: table.turn, segment: table.segment } as never;
  const ours = new Set(crew.map((c) => (c as { originalName: string }).originalName));
  const moved = crewOf(table)
    .filter((c) => !ours.has(c.card!.originalName!))
    .reduce<TableState>(
      (t, c) => tableReducer(t, { type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }),
      table,
    );
  return { ...initialGameState(moved), log: [flip] };
};
const crewOf = (t: TableState): CardInstance[] => attemptingCards(t, t.attempt!.missionIndex, t.attempt!.shipId)!;
const idOf = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!.id;
const crewId = (s: GameState, name: string) => idOf(crewOf(s.table), name);
const offerOf = (s: GameState, name: string): TriggerOffer | undefined => aboutToTriggersOf(s).find((o) => o.name === name);
const dispatch = (s: GameState, action: GameAction) => gameReducer(s, withShuffleOrders(s.table, action, s.log));
const take = (s: GameState, name: string, extra: { ids?: string[]; subject?: string } = {}) =>
  dispatch(s, { type: 'useTrigger', target: offerOf(s, name)!.target, ...extra });
const instanceOf = (s: GameState, id: string) => findInstanceAnywhere(s.table, id);
const pressAll = (s: GameState): GameState => {
  let game = s;
  for (let i = 0; i < 10 && !game.table.attempt?.revealSnapshot?.resolved && botResolveStepOf(game); i++)
    game = gameReducer(game, botResolveStepOf(game)!.press);
  return game;
};
// The attempting ship's card replaced with `row`, the same instance.
const shipAs = (s: GameState, row: object): GameState => {
  const { missionIndex, shipId } = s.table.attempt!;
  const missions = s.table.missions.map((m, i) =>
    i === missionIndex ? { ...m, ships: m.ships.map((sh) => (sh.id === shipId ? { ...sh, card: { ...sh.card!, ...row } } : sh)) } : m,
  );
  return { ...s, table: { ...s.table, missions } };
};
// The mission card of the first slot, which no attempt is at, replaced with `row`.
const firstMissionAs = (s: GameState, row: object): GameState => {
  const missions = s.table.missions.map((m, i) =>
    i === 0 ? { ...m, mission: { ...m.mission!, card: { ...m.mission!.card!, ...row } } } : m,
  );
  return { ...s, table: { ...s.table, missions } };
};
const stoppedOf = (s: GameState, id: string) => !!instanceOf(s, id)?.instance.stopped;
const prevented = (s: GameState) => s.table.attempt?.revealSnapshot?.preventedActions;

describe('the definitions (#2868)', () => {
  it.each([
    [FUTURE_ENTERPRISE, { preventsOne: true, instead: 'remove', useCost: [] }],
    [
      FERENGI_COMPUTER,
      {
        preventsOne: true,
        useCost: [{ kind: 'place', of: { kind: 'thisCard' }, to: { kind: 'beneathMission', title: 'Ferenginar' } }],
      },
    ],
  ])("%s: an optional prevent of a dilemma's pending action, quoting the card text", (title, fields) => {
    const card = cardData.find((r) => r.originalName === title)!;
    expect(card.gametext).toContain(TEXT(title).toLowerCase());
    expect(cardDefinitionOf(title)!.abilities[0]).toMatchObject({ is: 'action', opens: { when: 'dilemma.action' }, response: 'prevent' });
    expect(triggerRowsOf(title)[0]).toMatchObject({ source: 'table', may: true, event: { kind: 'aboutTo', byDilemma: true }, ...fields });
  });
});

describe('Future Enterprise Displaced Starship (#2868)', () => {
  it.each([
    ['kill', kills.models[0]],
    ['stop', stops.models[0]],
  ])('removes the non-Human [SF] personnel at its mission from the game in place of the %s', (op, model) => {
    const s = shipAs(deal(model, [COMMON, SF_VULCAN]), rowNamed(FUTURE_ENTERPRISE));
    const subject = crewId(s, SF_VULCAN.originalName);
    const used = take(s, FUTURE_ENTERPRISE);
    expect(prevented(used)).toEqual([expect.objectContaining({ op, ids: [subject], instead: 'remove' })]);
    expect(instanceOf(used, subject)).toMatchObject({ zone: 'discard', instance: { removedFromGame: true } });
    const verb = op === 'kill' ? 'killed' : 'stopped';
    expect(
      used.log
        .map(logEntryText)
        .some((t) => t.includes(`prevented ${SF_VULCAN.originalName} from being ${verb}, removed from the game instead`)),
    ).toBe(true);
    const done = pressAll(used);
    expect(instanceOf(done, subject)).toMatchObject({ zone: 'discard', instance: { removedFromGame: true } });
    const removed = done.log
      .flatMap((entry, i) => gameEventsOf(entry, done.table, done.log[i - 1]))
      .filter((e) => e.kind === 'removedFromGame');
    expect(removed).toEqual([expect.objectContaining({ from: 'instead', cards: [expect.objectContaining({ id: subject })] })]);
  });

  it('is not offered for a Human, a non-[SF] personnel, or with another ship', () => {
    expect(offerOf(shipAs(deal(kills.models[0], [COMMON, SF_HUMAN]), rowNamed(FUTURE_ENTERPRISE)), FUTURE_ENTERPRISE)).toBeUndefined();
    expect(offerOf(shipAs(deal(kills.models[0], [SF_VULCAN, COMMON]), rowNamed(FUTURE_ENTERPRISE)), FUTURE_ENTERPRISE)).toBeUndefined();
    expect(offerOf(deal(kills.models[0], [COMMON, SF_VULCAN]), FUTURE_ENTERPRISE)).toBeUndefined();
  });
});

describe('Ferengi Computer (#2868)', () => {
  const dealt = (crew: object[]) => firstMissionAs(deal(stops.models[0], crew), rowNamed(FERENGINAR));

  it('places itself beneath Ferenginar to prevent the stop of a [Fer] personnel present', () => {
    const s = dealt([rowNamed(FERENGI_COMPUTER), FERENGI]);
    const [computer, ferengi] = [crewId(s, FERENGI_COMPUTER), crewId(s, FERENGI.originalName)];
    const used = take(s, FERENGI_COMPUTER);
    expect(used.table.missions[0].underMission.map((c) => c.id)).toContain(computer);
    expect(prevented(used)).toEqual([expect.objectContaining({ op: 'stop', ids: [ferengi] })]);
    expect(used.log.map(logEntryText).some((t) => t.includes('placed it beneath Ferenginar'))).toBe(true);
    expect(stoppedOf(pressAll(used), ferengi)).toBe(false);
  });

  it('is not offered with no Ferenginar, for a non-[Fer] personnel, or on a kill', () => {
    expect(offerOf(deal(stops.models[0], [rowNamed(FERENGI_COMPUTER), FERENGI]), FERENGI_COMPUTER)).toBeUndefined();
    expect(offerOf(dealt([rowNamed(FERENGI_COMPUTER), COMMON]), FERENGI_COMPUTER)).toBeUndefined();
    expect(
      offerOf(firstMissionAs(deal(kills.models[0], [rowNamed(FERENGI_COMPUTER), FERENGI]), rowNamed(FERENGINAR)), FERENGI_COMPUTER),
    ).toBeUndefined();
  });
});
