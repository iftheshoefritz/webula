// Issue #2978 (12a-3 of #2758): Vidiian Harvester (63V007), an equipment of the attempting crew: "While facing a dilemma,
// you may discard a non-personnel card from hand to give one of your [Vid] personnel present Exobiology, Transporters, or
// a skill on your captive until the end of that dilemma." `?fixture=bot-drills` with the Harvester and Bridon, a [Vid]
// personnel of the card data, at the end of the attempting crew; the captive is invented.
import { act, renderHook } from '@testing-library/react';
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { type CardInstance } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { useEffectOffers } from '../../../app/decks/practice/useEffectOffers';
import { ATTEMPT_ABILITIES } from '../../../lib/attemptAbilities';
import { timedSkillsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const HARVESTER = 'Vidiian Harvester';
const BRIDON = 'Bridon';
const EVENT = 'Martial Law';
const PERSONNEL = 'Danara Pel Loving Life';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const captive: CardInstance = {
  id: 'captive',
  card: {
    collectorsinfo: 'captive',
    imagefile: 'captive',
    type: 'personnel',
    name: 'captive',
    originalName: 'Captive',
    affiliation: 'Federation',
    skills: 'Anthropology Geology',
    integrity: '5',
    cunning: '5',
    strength: '5',
    cost: '2',
  } as CardInstance['card'],
  face: 'up',
};

// `?fixture=bot-drills` with `crew` at the end of the attempting crew, only `hand` in the hand, and `brig` in the brig.
const deal = (crew: string[], hand: string[] = [], brig: CardInstance[] = []): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    crew: rowsOf(...crew),
    ...(hand.length ? { hand: rowsOf(...hand) } : {}),
  });
  return initialGameState({ ...table, hand: table.hand.filter((c) => hand.includes(c.card!.originalName!)), brig });
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState, name: string) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], name);
};
const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(HARVESTER));
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const rowOf = () => ATTEMPT_ABILITIES.find((a) => a.title === HARVESTER)!;

describe('Vidiian Harvester (#2978)', () => {
  it('quotes its game text', () => {
    expect(cardData.find((r) => r.originalName === HARVESTER)!.gametext).toContain(rowOf().text.toLowerCase());
  });

  it('is offered for each [Vid] personnel present, with a non-personnel card in hand', () => {
    const s = deal([HARVESTER, BRIDON], [EVENT], [captive]);
    expect(offersOf(s).map((o) => o.targetId)).toEqual([inPlay(s, BRIDON).id]);
    // No [Vid] personnel present, or only a personnel in hand: no offer.
    expect(offersOf(deal([HARVESTER], [EVENT], [captive]))).toEqual([]);
    expect(offersOf(deal([HARVESTER, BRIDON], [PERSONNEL], [captive]))).toEqual([]);
  });

  it('offers Exobiology, Transporters and each skill of the captive, and no third choice with no captive', () => {
    const s = deal([HARVESTER, BRIDON], [EVENT], [captive]);
    expect(gainOptionsOfOffer(s.table, offersOf(s)[0])).toEqual(['Exobiology', 'Transporters', 'skill:Anthropology', 'skill:Geology']);
    const none = deal([HARVESTER, BRIDON], [EVENT]);
    expect(gainOptionsOfOffer(none.table, offersOf(none)[0])).toEqual(['Exobiology', 'Transporters']);
  });

  it('discards the card, and the personnel gains the skill until the end of that dilemma', () => {
    const s = deal([HARVESTER, BRIDON], [EVENT], [captive]);
    const bridon = inPlay(s, BRIDON).id;
    const event = find(s.table.hand, EVENT).id;
    const used = run(s, {
      type: 'useAttemptAbility',
      id: inPlay(s, HARVESTER).id,
      index: rowOf().index,
      targetId: bridon,
      ids: [event],
      gains: ['skill:Geology'],
    });
    expect(used.table.discard.map((c) => c.id)).toContain(event);
    expect(skillsGained(used, bridon)).toEqual(['Geology']);
  });

  it('its button asks for the skill, then the card of the cost, and the pick pays the use', () => {
    let game = deal([HARVESTER, BRIDON], [EVENT], [captive]);
    const bridon = inPlay(game, BRIDON).id;
    const event = find(game.table.hand, EVENT).id;
    const dispatch = jest.fn((action: GameAction) => {
      game = gameReducer(game, action);
    });
    const view = renderHook(() => useEffectOffers({ table: game.table, game, dispatch } as never));
    const offer = view.result.current.abilityOffers.find((o) => o.name.startsWith(HARVESTER))!;
    act(() => view.result.current.takeStripAbility(offer));
    const skill = view.result.current.abilityCostStep;
    if (skill?.step !== 'chooseSkill') throw new Error('no skill pick');
    expect(skill.skills).toEqual(['Exobiology', 'Transporters', 'skill:Anthropology', 'skill:Geology']);
    act(() => skill.onChoose('Transporters'));
    expect(dispatch).not.toHaveBeenCalled();
    const cost = view.result.current.abilityCostStep;
    if (cost?.step !== 'orderCost') throw new Error('no cost pick');
    expect(cost.cards.map((c) => c.card!.originalName)).toEqual([EVENT]);
    act(() => cost.onPay([event]));
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(game.table.discard.map((c) => c.id)).toContain(event);
    expect(skillsGained(game, bridon)).toEqual(['Transporters']);
  });
});
