// Issue #2945 (part 6d-3 of #2809, of #2765): a personnel that, "When this personnel is facing a dilemma", reveals three
// Androids from hand to become a species of the player's choice until the end of that dilemma. It is an attempt ability
// of the card itself, offered at the moments of the facing (Execute Orders › Facing Dilemmas, p. 11). The reveal is the
// cost, what comes before "to" (Glossary › actions, p. 15), and the revealed cards return to the hand (Glossary ›
// reveal, p. 19). The species replaces hers while it lasts (`TimedChange.species`), and the dilemma bot reads it.
//
// Juliana Tainer Unknowing Automaton (26V044): "When this personnel is facing a dilemma, you may reveal three Androids
// from hand to make this personnel become a species of your choice until the end of that dilemma."
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOfOffer } from '../../../app/decks/practice/attemptAbilities';
import { botResolveOf, pileTableInputOf } from '../../../app/decks/practice/attempt';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { type CardInstance, type TableAction } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { pilePersonnelOf } from '../../../lib/dilemmaBot/pile/pile';
import { timedSpeciesOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const JULIANA = 'Juliana Tainer Unknowing Automaton';
const ANDROIDS = ['Data Pinocchio', 'Data Loyal Brother', 'Data Aspirer'];

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

// `?fixture=bot-drills` (Bynars' Password revealed at Bilana System, a space mission) with Juliana at the end of the
// attempting crew and `hand` at the end of the hand.
const deal = (hand: string[]): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, { crew: rowsOf(JULIANA), hand: rowsOf(...hand) });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], JULIANA);
};
const offersOf = (s: GameState) => facingDilemmaOffersOf(s).filter((o) => o.name.startsWith(JULIANA));
// Her species as the dilemma bot reads it: her row of `pileTableInputOf`, as a pile personnel.
const botSpecies = (s: GameState, id: string) => {
  const attempt = s.table.attempt!;
  const row = pileTableInputOf(s.table, attempt.missionIndex, attempt.shipId).cards.find((c) => c.id === id)!.card!;
  return pilePersonnelOf(row).species;
};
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

describe('the row (#2945)', () => {
  const row = ATTEMPT_ABILITIES.find((a) => a.title === JULIANA)!;

  it('quotes its game text, a "When" of its own while facing a dilemma', () => {
    expect(cardData.find((r) => r.originalName === JULIANA)!.gametext).toContain(row.text.toLowerCase());
    expect(row).toMatchObject({
      window: 'facingDilemma',
      steps: [{ kind: 'gain', target: 'self', of: { kind: 'species' }, until: 'dilemma' }],
    });
    expect(row.source).toBeUndefined();
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(JULIANA)!.abilities.find((a) => a.clause === row.text)!.opens).toEqual({ when: 'dilemma.action' });
  });
});

describe('Juliana Tainer Unknowing Automaton (#2945)', () => {
  const s = deal(ANDROIDS);
  const juliana = inPlay(s).id;
  const androids = ANDROIDS.map((n) => find(s.table.hand, n).id);
  const index = ATTEMPT_ABILITIES.filter((a) => a.title === JULIANA)[0].index;

  it('is offered to herself, and not with two Androids in hand', () => {
    expect(offersOf(s).map((o) => o.targetId)).toEqual([juliana]);
    expect(offersOf(deal(ANDROIDS.slice(0, 2)))).toEqual([]);
  });

  it('offers each species of the card data once, a compound species split into its parts', () => {
    const options = gainOptionsOfOffer(s.table, offersOf(s)[0]);
    expect(options).toEqual(expect.arrayContaining(['Romulan', 'Human', 'Klingon', 'Android']));
    expect(options.some((k) => k.includes('/'))).toBe(false);
    expect(new Set(options).size).toBe(options.length);
  });

  it('reveals the three Androids, which stay in hand, and she is a Romulan alone until the end of that dilemma', () => {
    expect(botSpecies(s, juliana)).toEqual(['android']);
    const used = run(s, { type: 'useAttemptAbility', id: juliana, index, targetId: juliana, ids: androids, gains: ['Romulan'] });
    expect(used.table.hand.map((c) => c.id)).toEqual(expect.arrayContaining(androids));
    expect(timedSpeciesOf(tableReadOf(used.table).view, juliana)).toBe('Romulan');
    expect(used.table.attempt?.timed?.[0]).toMatchObject({ species: 'Romulan', untilDilemma: s.table.dilemmaStack[0].id });
    // "Become" replaces her species: the bot's species tests read Romulan, and no longer Android.
    expect(botSpecies(used, juliana)).toEqual(['romulan']);
    expect(logEntryText(used.log.find((e) => e.kind === 'attemptAbilityUsed')!)).toContain('become Romulan');
    // The end of that dilemma ends it.
    const after = resolve(used);
    expect(timedSpeciesOf(tableReadOf(after.table).view, juliana)).toBeUndefined();
    expect(botSpecies(after, juliana)).toEqual(['android']);
    expect(run(used, { type: 'undo' }).table).toEqual(s.table);
  });

  it('refuses a species that is not one of the card data', () => {
    const used = run(s, { type: 'useAttemptAbility', id: juliana, index, targetId: juliana, ids: androids, gains: ['Wookiee'] });
    expect(used.table).toEqual(s.table);
  });
});
