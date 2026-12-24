// Issue #2918 (6c-1 of #2808, part of #2765): four personnel that, "When this personnel is an eligible target for a
// random selection", may exclude a personnel present from that selection. Each is an attempt ability row of the facing
// (`excludeChosen`, Shrouded in Light's seam) that leaves one chosen personnel out of the random selections of the
// faced dilemma's own text (Glossary › selections, p. 19: "When a card is to be chosen by random selection, shuffle
// together all eligible cards …"). Arak'Taral, Remata'Klan, Travis Mayweather, L'Kor and Becalmed are real; the
// Klingon of the hand is invented.
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { withShuffleOrders } from '../../../app/decks/practice/game/withShuffleOrders';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import type { CardInstance, TableState } from '../../../app/decks/practice/tableReducer';
import { attemptAbilitiesOfTitle, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const ARAK = "Arak'Taral Suspicious Second";
const REMATA = "Remata'Klan Unit Leader";
const TRAVIS = 'Travis Mayweather Opportunistic Sergeant';
const LKOR = "L'Kor Ranking Elder";

const CLAUSES: Record<string, string> = {
  [ARAK]:
    'When this personnel is an eligible target for a random selection, you may exclude a [Cmd] personnel present from that selection.',
  [REMATA]:
    'When this personnel is an eligible target for a random selection, you may exclude another [Dom] personnel present from that selection.',
  [TRAVIS]:
    'When this personnel is an eligible target for a random selection, if you have no cards in hand, you may exclude a [SF] personnel present from that selection.',
  [LKOR]:
    'When this personnel is an eligible target for a random selection, you may discard a Klingon from hand to exclude a [Rom] personnel (or two Klingons) present from that selection.',
};

const run = (s: GameState, ...actions: GameAction[]) => actions.reduce((g, a) => gameReducer(g, withShuffleOrders(g.table, a, g.log)), s);

describe('the rows (#2918)', () => {
  it.each(Object.entries(CLAUSES))('%s quotes its clause in a facing row that excludes one chosen personnel', (title, clause) => {
    // L'Kor has a second row, for the second of "two Klingons".
    const one = [clause, 'attemptAbility'];
    expect(cardDefinitionOf(title)!.abilities.map((a) => [a.clause, a.model?.concern])).toEqual(title === LKOR ? [one, one] : [one]);
    const [row] = attemptAbilitiesOfTitle(title);
    expect(row).toMatchObject({ window: 'facingDilemma', text: clause });
    expect(row.source).toBeUndefined();
    expect(row.steps).toEqual([
      expect.objectContaining({
        kind: 'changeSelection',
        to: 'excludeChosen',
        until: 'dilemma',
        max: 1,
        ...(title === REMATA ? { another: true } : {}),
      }),
    ]);
    expect(attemptAbilityRowValid(row)).toBe(true);
  });
});

describe('a random selection of a dilemma (#2918)', () => {
  const rowOf = (name: string) => {
    const row = cardData.find((r) => r.originalName === name);
    if (!row) throw new Error(`no card ${name}`);
    return row;
  };
  const klingon: CardInstance = {
    id: 'hand-klingon',
    card: {
      collectorsinfo: 'hand-klingon',
      imagefile: 'hand-klingon',
      type: 'personnel',
      name: 'invented warrior',
      originalName: 'Invented Warrior',
      species: 'Klingon',
      cost: '2',
    } as CardInstance['card'],
    face: 'up',
  };
  // `?fixture=bot-resolve-becalmed` (Becalmed, "Randomly select three personnel. …", revealed at Bilana System's crew
  // with its roll kept), with the four at the end of the crew and the hand set to `hand`.
  function deal(hand: CardInstance[] = []): GameState {
    const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, { crew: [ARAK, REMATA, TRAVIS, LKOR].map(rowOf) });
    return initialGameState({ ...table, hand });
  }
  const facingOf = (t: TableState) => t.missions[2].ships[0].crew!.filter((c) => c.card?.type === 'personnel' && !c.stopped);
  const idOf = (t: TableState, name: string) => facingOf(t).find((c) => c.card?.originalName === name)!.id;
  const targetsOf = (s: GameState, name: string) =>
    facingDilemmaOffersOf(s)
      .filter((o) => o.name === name)
      .map((o) => o.targetId);

  it("Arak'Taral excludes a [Cmd] personnel, once each dilemma", () => {
    const state = deal();
    const remata = idOf(state.table, REMATA);
    expect(targetsOf(state, ARAK)).toEqual(expect.arrayContaining([remata, idOf(state.table, LKOR)]));
    expect(targetsOf(state, ARAK)).not.toContain(idOf(state.table, ARAK));
    const used = run(state, { type: 'useAttemptAbility', id: idOf(state.table, ARAK), index: 0, targetId: remata });
    const top = used.table.dilemmaStack[0];
    expect(used.table.attempt!.timed).toEqual([
      expect.objectContaining({ title: ARAK, targetId: top.id, selection: 'excludeChosen', excluded: remata, untilDilemma: top.id }),
    ]);
    expect(used.table.attempt!.revealSnapshot!.picks!.flat()).not.toContain(remata);
    expect(targetsOf(used, ARAK)).toEqual([]);
  });

  it("Remata'Klan excludes another [Dom] personnel, never himself", () => {
    const state = deal();
    expect(targetsOf(state, REMATA)).toEqual([idOf(state.table, ARAK)]);
  });

  it('Travis Mayweather excludes a [SF] personnel only while the hand is empty', () => {
    expect(targetsOf(deal([klingon]), TRAVIS)).toEqual([]);
    const state = deal();
    expect(targetsOf(state, TRAVIS)).toContain(idOf(state.table, TRAVIS));
    expect(targetsOf(state, TRAVIS)).not.toContain(idOf(state.table, ARAK));
  });

  it("L'Kor discards a Klingon from hand to exclude a [Rom] personnel or a Klingon", () => {
    expect(targetsOf(deal(), LKOR)).toEqual([]);
    const state = deal([klingon]);
    const lkor = idOf(state.table, LKOR);
    expect(targetsOf(state, LKOR)).toContain(lkor);
    expect(targetsOf(state, LKOR)).not.toContain(idOf(state.table, ARAK));
    const used = run(state, { type: 'useAttemptAbility', id: lkor, index: 0, targetId: lkor, picks: [[klingon.id]] });
    expect(used.table.hand).toEqual([]);
    expect(used.table.discard.map((c) => c.id)).toContain(klingon.id);
    expect(used.table.attempt!.timed).toEqual([expect.objectContaining({ title: LKOR, selection: 'excludeChosen', excluded: lkor })]);
  });

  it("L'Kor excludes a second Klingon for the one cost, and no third, nor a second personnel after a [Rom] one", () => {
    const second: CardInstance = { ...klingon, id: 'crew-klingon' };
    const third: CardInstance = { ...klingon, id: 'crew-klingon-2' };
    const romulan: CardInstance = {
      ...klingon,
      id: 'crew-romulan',
      card: { ...klingon.card, species: 'Romulan', affiliation: 'Romulan' } as CardInstance['card'],
    };
    const base = deal([klingon, { ...klingon, id: 'hand-klingon-2' }]);
    const state: GameState = {
      ...base,
      table: {
        ...base.table,
        missions: base.table.missions.map((m, i) =>
          i === 2 ? { ...m, ships: m.ships.map((ship, j) => (j ? ship : { ...ship, crew: [...ship.crew!, second, third, romulan] })) } : m,
        ),
      },
    };
    const lkor = idOf(state.table, LKOR);
    expect(facingDilemmaOffersOf(state).filter((o) => o.id === lkor && o.ability.index === 1)).toEqual([]);
    const pay = (targetId: string) => run(state, { type: 'useAttemptAbility', id: lkor, index: 0, targetId, picks: [[klingon.id]] });
    const first = pay(second.id);
    expect(targetsOf(first, LKOR).sort()).toEqual([lkor, third.id].sort());
    const both = run(first, { type: 'useAttemptAbility', id: lkor, index: 1, targetId: third.id });
    expect(both.table.attempt!.timed!.map((t) => t.excluded)).toEqual([second.id, third.id]);
    expect(both.table.hand.map((c) => c.id)).toEqual(['hand-klingon-2']);
    expect(targetsOf(both, LKOR)).toEqual([]);
    expect(targetsOf(pay(romulan.id), LKOR)).toEqual([]);
  });
});
