// Issue #2985 (11b-3 of #2789, of #2770): two "While this personnel is facing a dilemma" actions that cost 5 points,
// each with a gain of its own: two different skills or an attribute of a personnel present (Melora Pazlar), and every
// skill the attempted mission's requirements name (Richard Galen). `?fixture=bot-drills` attempts Bilana System, "2
// Engineer, Leadership, Navigation, and Cunning>36", and faces Bynars' Password, whose bot play stops a personnel unless
// one personnel has 2 Engineer or 2 Programming.
//
// Melora Pazlar Independent Personality (18V026): "While this personnel is facing a dilemma, you may lose 5 points to
// choose one: make her gain two different skills on a personnel present; or make her gain an attribute on a personnel
// present. This effect lasts until the end of this turn. You may do this only once each turn."
//
// Richard Galen Legendary Archaeologist (23V045): "When you play this personnel, you may download an Artifact. While
// this personnel is facing a dilemma, you may lose 5 points to have a personnel present gain all skills that this
// mission has in its requirements until the end of this mission attempt."
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { EACH_SEPARATOR, facingDilemmaOffersOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { skillLevelsOnTableOf } from '../../../app/decks/practice/orders';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf } from '../../../lib/modifiers';
import { ONCE_EACH_TURN } from '../../../lib/useLimit';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const MELORA = 'Melora Pazlar Independent Personality'; // Astrometrics Navigation Programming Science
const GALEN = 'Richard Galen Legendary Archaeologist';
const SEVEN = 'Seven of Nine Undercover Operative'; // Engineer Physics Programming Science, of the fixture's crew

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` with `crew` at the end of the attempting crew, and a score of 10.
const deal = (crew: string[], score = 10): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(...crew) });
  return initialGameState({ ...table, score });
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const crewOf = (s: GameState) =>
  s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!.crew ?? [];
const inPlay = (s: GameState, name: string) => find(crewOf(s), name);
const offersOf = (s: GameState, title: string) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(title));
const skills = (s: GameState, id: string) => skillLevelsOnTableOf(s.table, id);
const gametextOf = (title: string) => cardData.find((r) => r.originalName === title)!.gametext;
const rowOf = (title: string) => ATTEMPT_ABILITIES.find((a) => a.title === title)!;
const stopped = (s: GameState) => crewOf(s).filter((c) => c.stopped).length;
const resolve = (s: GameState): GameState => {
  const r = botResolveOf(s.table);
  if (!r.resolvable) throw new Error('not resolvable');
  const action: TableAction = {
    type: 'resolveDilemma',
    dilemmaId: s.table.dilemmaStack[0].id,
    dilemma: "Bynars' Password",
    changes: r.changes,
    notes: r.notes,
    ...(r.move ? { move: r.move } : {}),
  };
  return run(s, action);
};
const endTurn = (s: GameState): GameState => {
  let end = run(s, { type: 'endAttempt' });
  for (let i = 0; i < 8 && end.table.turn === s.table.turn; i++) end = run(end, { type: 'advanceSegment' });
  return end;
};
// Every personnel of the crew but `keep` with Medical as their only printed skill.
const onlyMedical = (s: GameState, ...keep: string[]): GameState => {
  const index = s.table.attempt!.missionIndex;
  return {
    ...s,
    table: {
      ...s.table,
      missions: s.table.missions.map((m, i) =>
        i !== index
          ? m
          : {
              ...m,
              ships: m.ships.map((sh) => ({
                ...sh,
                crew: (sh.crew ?? []).map((c) =>
                  keep.includes(c.card!.originalName!) ? c : { ...c, card: { ...c.card!, skills: 'Medical' } },
                ),
              })),
            },
      ),
    },
  };
};

describe.each([MELORA, GALEN])('the row of %s (#2985)', (title) => {
  it('quotes its game text', () => {
    const row = rowOf(title);
    expect(gametextOf(title)).toContain(row.text.toLowerCase());
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(title)!.abilities.some((a) => a.clause === row.text)).toBe(true);
    expect(row).toMatchObject({ window: 'facingDilemma', cost: [{ kind: 'score', points: -5 }] });
  });
});

describe('Melora Pazlar Independent Personality (#2985)', () => {
  const s = deal([MELORA]);
  const melora = inPlay(s, MELORA).id;
  const seven = inPlay(s, SEVEN).id;
  const use = (g: GameState, pick: string) =>
    run(g, { type: 'useAttemptAbility', id: melora, index: rowOf(MELORA).index, targetId: melora, gains: [pick] });
  const pair = (...k: string[]) => k.join(EACH_SEPARATOR);

  it('is her own row, until the end of the turn, once each turn', () => {
    expect(rowOf(MELORA)).toMatchObject({ limit: ONCE_EACH_TURN });
    expect(rowOf(MELORA).steps).toEqual([expect.objectContaining({ kind: 'gain', target: 'self', until: 'turn' })]);
  });

  it('offers each pair of different skills of one personnel present, and each attribute of one, never her own', () => {
    const [offer] = offersOf(s, MELORA);
    expect(offer.targetId).toBe(melora);
    const options = gainOptionsOfOffer(s.table, offer, 0);
    expect(options).toEqual(expect.arrayContaining([pair('Engineer', 'Physics'), pair('Physics', 'Programming'), `${seven}:cunning`]));
    // Two levels of one skill are no pair of different skills.
    expect(options.filter((k) => k.split(EACH_SEPARATOR).length === 2).every((k) => new Set(k.split(EACH_SEPARATOR)).size === 2)).toBe(
      true,
    );
    expect(options.some((k) => k.startsWith(`${melora}:`))).toBe(false);
    expect(offersOf(deal([MELORA], 0), MELORA)).toEqual([]);
  });

  it('a personnel with one skill gives no pair, only attributes', () => {
    const one = onlyMedical(s, MELORA);
    const options = gainOptionsOfOffer(one.table, offersOf(one, MELORA)[0], 0);
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((k) => /:(integrity|cunning|strength)$/.test(k))).toBe(true);
  });

  it('loses 5 points; she gains both skills until the end of the turn, past the dilemma and the attempt', () => {
    const used = use(s, pair('Engineer', 'Physics'));
    expect(used.table.score).toBe(5);
    expect(skills(used, melora)).toEqual([...skills(s, melora), 'Engineer', 'Physics']);
    expect(offersOf(used, MELORA)).toEqual([]);
    expect(use(used, pair('Physics', 'Programming'))).toBe(used);
    expect(skills(resolve(used), melora)).toEqual(skills(used, melora));
    expect(skills(run(used, { type: 'endAttempt' }), melora)).toEqual(skills(used, melora));
    expect(skills(endTurn(used), melora)).toEqual(skills(s, melora));
  });

  it('gains a picked attribute of a personnel present, as the table reads it', () => {
    const attr = (g: GameState) => attributeOf(tableReadOf(g.table).view, modifierCardOf(inPlay(g, MELORA)), 'cunning');
    const sevenCunning = attributeOf(tableReadOf(s.table).view, modifierCardOf(inPlay(s, SEVEN)), 'cunning');
    expect(attr(use(s, `${seven}:cunning`))).toBe(attr(s) + sevenCunning);
  });

  it("a gained second level of Programming reaches the bot's Resolve of Bynars' Password", () => {
    const bare = onlyMedical(s, MELORA, SEVEN);
    expect(stopped(resolve(bare))).toBe(1);
    // Engineer and Programming of Seven of Nine: she has Programming already, so 2 Programming.
    expect(stopped(resolve(use(bare, pair('Engineer', 'Programming'))))).toBe(0);
  });

  it("the dilemma's chip and her button each take one pick, and the pick gains both skills", () => {
    let game = s;
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    const picks = view.result.current.facingAbilities.find((a) => a.name.startsWith(MELORA))!.picks;
    const pick = picks.find((p) => p.text.includes('Engineer') && p.text.includes('Physics'))!;
    act(() => pick.onPick());
    expect(game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(skills(game, melora)).toEqual([...skills(s, melora), 'Engineer', 'Physics']);
  });
});

describe('Richard Galen Legendary Archaeologist (#2985)', () => {
  const s = deal([MELORA, GALEN]);
  const galen = inPlay(s, GALEN).id;
  const melora = inPlay(s, MELORA).id;
  const use = (g: GameState, targetId: string) =>
    run(g, { type: 'useAttemptAbility', id: galen, index: rowOf(GALEN).index, targetId, gains: ['all'] });
  const required = ['Engineer', 'Engineer', 'Leadership', 'Navigation'];

  it('keeps his play download, and has no limit', () => {
    expect(cardDefinitionOf(GALEN)!.abilities.map((a) => a.clause)[0]).toBe('When you play this personnel, you may download an Artifact.');
    expect(rowOf(GALEN).limit).toBeUndefined();
    expect(rowOf(GALEN).steps).toEqual([
      expect.objectContaining({
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'skillRequiredByAttemptedMission', all: true },
        until: 'attempt',
      }),
    ]);
  });

  it('is offered to each personnel present, him too, with one value and no pick', () => {
    const offers = offersOf(s, GALEN);
    expect(offers.map((o) => o.targetId)).toEqual(expect.arrayContaining([galen, melora]));
    expect(offers).toHaveLength(crewOf(s).length);
    expect(gainOptionsOfOffer(s.table, offers[0], 0)).toEqual(['all']);
    expect(offersOf(deal([GALEN], 0), GALEN)).toEqual([]);
  });

  it('loses 5 points; the personnel gains each skill of the requirements at its level until the end of the attempt', () => {
    const used = use(s, melora);
    expect(used.table.score).toBe(5);
    expect(skills(used, melora)).toEqual([...skills(s, melora), ...required]);
    expect(skills(resolve(used), melora)).toEqual(skills(used, melora));
    expect(skills(run(used, { type: 'endAttempt' }), melora)).toEqual(skills(s, melora));
  });

  it('may be used again, for 5 more points each time', () => {
    const twice = use(use(s, melora), galen);
    expect(twice.table.score).toBe(0);
    expect(skills(twice, galen)).toEqual([...skills(s, galen), ...required]);
    expect(offersOf(twice, GALEN)).toEqual([]);
  });

  it("the gained 2 Engineer reaches the bot's Resolve of Bynars' Password", () => {
    // With no Engineer nor Programming in the crew, the dilemma stops them all.
    const bare = onlyMedical(s, GALEN);
    expect(stopped(resolve(bare))).toBe(crewOf(bare).length);
    expect(stopped(resolve(use(bare, galen)))).toBe(0);
  });

  it("the dilemma's chip and the strip's button each use it with no pick of a skill", () => {
    let game = s;
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    const picks = view.result.current.facingAbilities.find((a) => a.name.startsWith(GALEN))!.picks;
    // One pick per personnel present, each with every skill.
    expect(picks).toHaveLength(crewOf(s).length);
    expect(picks.every((p) => p.text.endsWith('gains Engineer, Engineer, Leadership, Navigation'))).toBe(true);
    const offer = view.result.current.abilityOffers.find((o) => o.name.startsWith(GALEN) && o.targetId === melora)!;
    act(() => view.result.current.takeStripAbility(offer));
    expect(game.log.at(-1)).toMatchObject({ kind: 'attemptAbilityUsed' });
    expect(skills(game, melora)).toEqual([...skills(s, melora), ...required]);
  });
});
