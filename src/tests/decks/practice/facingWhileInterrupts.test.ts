// Issue #2600 (batch 11 of #2361, part A): the interrupts of the hand used while a personnel faces a dilemma that act
// on the attempt. "Interrupts will indicate when they can be used by using the word "when" (meaning the interrupt can
// only be played when the indicated trigger occurs), the word "while" (meaning the interrupt can be played any time the
// indicated condition is true)" (Play and Draw Cards, p. 8). "Response actions triggered "when" personnel are "facing a
// dilemma" can only be used once per dilemma" (Glossary › actions › Response actions, p. 15). The interrupts are the
// real cards, on the table of `?fixture=bot-resolve-becalmed`: Becalmed revealed at Bilana System, a space mission.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf, gainOptionsOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { gameEventsOf } from '../../../app/decks/practice/gameEvents';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { botResolveStepOf } from '../../../app/decks/practice/resolvePress';
import { modifierCardOf, tableReadOf } from '../../../app/decks/practice/tableView';
import { findInstanceAnywhere, type CardInstance, type TableState } from '../../../app/decks/practice/tableReducer';
import { pendingTriggersOf } from '../../../app/decks/practice/triggers';
import { triggerUseStepOf } from '../../../app/decks/practice/triggerUsePick';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf } from '../../../lib/attemptAbilities';
import { cardDefinitionOf } from '../../../lib/cards';
import { attributeOf, timedSkillsOf } from '../../../lib/modifiers';
import { triggerRowsOf } from '../../../lib/triggers';
import { cardData, dealBotFixture, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const BRAIN_DEAD = 'Are You Brain Dead?!';
const SURPRISE_AUDIT = 'Surprise Audit';
const UNTAPPED = 'Untapped Influence';

const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));
const rowOf = (name: string) => cardData.find((r) => r.originalName === name)!;
const gametextOf = (title: string) => rowOf(title).gametext;

// `?fixture=bot-resolve-becalmed` with `hand` at the end of the hand and `crew` at the end of the crew.
const deal = (cards: { hand?: string[]; crew?: string[] }, edit: (t: TableState) => TableState = (t) => t): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-resolve-becalmed', true, {
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
  });
  return initialGameState(edit(table));
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const press = (s: GameState) => run(s, botResolveStepOf(s)!.press);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const handOf = (s: GameState, name: string) => s.table.hand.filter((c) => c.card?.originalName === name).map((c) => c.id);
const crewOf = (s: GameState) =>
  s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!.crew ?? [];
const facing = (s: GameState) => crewOf(s).filter((c) => c.card?.type === 'personnel' && !c.stopped);
const offersOf = (s: GameState, title: string) => pendingTriggersOf(s).filter((o) => o.name === title);

describe('the definitions (#2600)', () => {
  it.each([BRAIN_DEAD, SURPRISE_AUDIT])('%s quotes its game text, a trigger row of the hand at the facing', (title) => {
    const [row] = triggerRowsOf(title);
    expect(row.text.toLowerCase()).toBe(gametextOf(title));
    expect(row).toMatchObject({ source: 'hand', event: { kind: 'facingDilemma' } });
  });

  it('opens Are You Brain Dead?! by a "While" and Surprise Audit by a "When"', () => {
    expect(cardDefinitionOf(BRAIN_DEAD)!.abilities[0].opens).toEqual({ while: 'personnelFacing', during: 'facingDilemma' });
    expect(cardDefinitionOf(SURPRISE_AUDIT)!.abilities[0].opens).toEqual({ when: 'dilemma.action' });
  });

  it('quotes the game text of Untapped Influence, an attempt ability of the hand while facing a dilemma', () => {
    const row = ATTEMPT_ABILITIES.find((a) => a.title === UNTAPPED)!;
    expect(row.text.toLowerCase()).toBe(gametextOf(UNTAPPED));
    expect(row).toMatchObject({ window: 'facingDilemma', source: 'hand', who: [{ icons: ['[tn]'] }] });
    expect(attemptAbilityRowValid(row)).toBe(true);
    expect(cardDefinitionOf(UNTAPPED)!.abilities[0].opens).toEqual({ while: 'personnelFacing', during: 'facingDilemma' });
  });
});

describe('Are You Brain Dead?! (#2600)', () => {
  const TEXT = 'While your personnel is facing a dilemma, stop that personnel.';
  const s = press(deal({ hand: [BRAIN_DEAD, BRAIN_DEAD] }));
  const [first, second] = handOf(s, BRAIN_DEAD);
  const offerOf = (g: GameState, id: string) => offersOf(g, BRAIN_DEAD).find((o) => o.source?.id === id)!;

  it('is offered from the hand while a dilemma is faced, and not with no dilemma faced', () => {
    expect(triggerRowsOf(BRAIN_DEAD)[0].text).toBe(TEXT);
    expect(offersOf(s, BRAIN_DEAD).map((o) => o.source?.id)).toEqual([first, second]);
    const idle = initialGameState(dealBotFixture({ hand: rowsOf(BRAIN_DEAD) }));
    expect(offersOf(idle, BRAIN_DEAD)).toEqual([]);
  });

  it('stops the facing personnel the use names, and goes to the discard pile', () => {
    const target = facing(s)[1].id;
    const used = run(s, { type: 'useTrigger', target: offerOf(s, first).target, subject: target });
    expect(findInstanceAnywhere(used.table, target)!.instance.stopped).toBe(true);
    expect(facing(used).map((c) => c.id)).not.toContain(target);
    expect(used.table.discard.map((c) => c.id)).toContain(first);
    expect(used.table.resolving).toEqual([]);
    expect(gameEventsOf(used.log.at(-1)!, used.table)).toContainEqual(
      expect.objectContaining({ kind: 'stopped', cards: [expect.objectContaining({ id: target })] }),
    );
    expect(logEntryText(used.log.at(-1)!)).toContain(BRAIN_DEAD);
  });

  it('names no personnel that is not facing the dilemma, and none with several facing it', () => {
    const away = s.table.missions.flatMap((m) => m.awayTeam).find((c) => c.card?.type === 'personnel')!;
    expect(run(s, { type: 'useTrigger', target: offerOf(s, first).target, subject: away.id })).toBe(s);
    expect(run(s, { type: 'useTrigger', target: offerOf(s, first).target })).toBe(s);
  });

  it('asks the page for the personnel to stop among those facing the dilemma', () => {
    const step = triggerUseStepOf(offerOf(s, first), s.table, { target: offerOf(s, first).target }, jest.fn(), jest.fn());
    expect(step).toMatchObject({ action: 'Choose', count: 1 });
    expect(step!.cards.map((c) => c.id)).toEqual(facing(s).map((c) => c.id));
  });

  it('has no once-per-dilemma limit: a second copy is offered again on the same dilemma', () => {
    const used = run(s, { type: 'useTrigger', target: offerOf(s, first).target, subject: facing(s)[0].id });
    expect(offersOf(used, BRAIN_DEAD).map((o) => o.source?.id)).toEqual([second]);
    const again = run(used, { type: 'useTrigger', target: offerOf(used, second).target, subject: facing(used)[0].id });
    expect(again.table.discard.map((c) => c.id)).toEqual(expect.arrayContaining([first, second]));
  });
});

describe('Surprise Audit (#2600)', () => {
  const FER = 'Quark Resistance Informant';
  // Ferenginar takes the first slot's place, with Quark beneath it, the player's own, and a score of 10 to lose from.
  const withFerenginar =
    (beneath: string[] = [FER], score = 10) =>
    (t: TableState): TableState => ({
      ...t,
      score,
      missions: t.missions.map((m, i) =>
        i === 0
          ? {
              ...m,
              mission: { id: 'ferenginar', card: rowOf('Ferenginar Financial Hub'), face: 'up' },
              underMission: beneath.map((name, k) => ({ id: `beneath-${k}`, card: rowOf(name), face: 'up' as const })),
            }
          : m,
      ),
    });
  const dealAudit = (beneath?: string[], score?: number) => press(deal({ hand: [SURPRISE_AUDIT] }, withFerenginar(beneath, score)));
  const s = dealAudit();

  it('is offered at the facing of a space mission with a [Fer] personnel beneath Ferenginar', () => {
    expect(offersOf(s, SURPRISE_AUDIT)).toHaveLength(1);
    expect(offersOf(dealAudit(['Leeta Rebel Supporter']), SURPRISE_AUDIT)).toEqual([]);
    expect(offersOf(dealAudit([]), SURPRISE_AUDIT)).toEqual([]);
    // "If the cost is losing points, you must have points to lose" (Play and Draw Cards › Paying Costs, p. 8).
    expect(offersOf(dealAudit(undefined, 0), SURPRISE_AUDIT)).toEqual([]);
    expect(offersOf(press(deal({ hand: [SURPRISE_AUDIT] })), SURPRISE_AUDIT)).toEqual([]);
  });

  it('is not offered when the facing personnel are aboard no ship', () => {
    const planet = s.table.attempt!.shipId;
    const away: GameState = { ...s, table: { ...s.table, attempt: { ...s.table.attempt!, shipId: undefined } } };
    expect(planet).toBeDefined();
    expect(offersOf(away, SURPRISE_AUDIT)).toEqual([]);
  });

  it('loses 5 points and places the [Fer] personnel aboard the attempting ship, joining the attempt, once per dilemma', () => {
    const before = s.table.score;
    const used = run(s, { type: 'useTrigger', target: offersOf(s, SURPRISE_AUDIT)[0].target });
    expect(used.table.score).toBe(before - 5);
    const placed = run(used, { type: 'effectStep', ids: ['beneath-0'] } as GameAction);
    const quark = find(crewOf(placed), FER);
    expect(quark.id).toBe('beneath-0');
    expect(quark.stopped).toBeFalsy();
    expect(placed.table.missions[0].underMission).toEqual([]);
    expect(placed.table.discard.map((c) => c.card?.originalName)).toContain(SURPRISE_AUDIT);
    expect(logEntryText(placed.log.at(-1)!)).toContain(`placed ${FER} from beneath Ferenginar in the mission attempt`);
    expect(offersOf(placed, SURPRISE_AUDIT)).toEqual([]);
  });
});

describe('Untapped Influence (#2600)', () => {
  const TN = 'Leeta Rebel Supporter';
  const ABDUCTION = 'Alien Abduction';
  const removed = (t: TableState): TableState => ({
    ...t,
    discard: [...t.discard, { id: 'removed-dilemma', card: rowOf(ABDUCTION), face: 'up', removedFromGame: true }],
  });
  const s = deal({ hand: [UNTAPPED], crew: [TN] }, removed);
  const untapped = handOf(s, UNTAPPED)[0];
  const leeta = find(crewOf(s), TN).id;
  const offers = (g: GameState) => facingDilemmaOffersOf(g).filter((o) => o.name.startsWith(UNTAPPED));
  const step = gainStepsOf(ATTEMPT_ABILITIES.find((a) => a.title === UNTAPPED)!)[0];

  it('is offered for a [TN] personnel alone, with the skills that dilemma requires and its cost as attributes', () => {
    expect(offers(s).map((o) => o.targetId)).toEqual([leeta]);
    expect(gainOptionsOf(s.table, step, leeta).map((o) => o.text)).toEqual([
      `gains Engineer (${ABDUCTION})`,
      `gains Medical (${ABDUCTION})`,
      `gains Physics (${ABDUCTION})`,
      `gains Transporters (${ABDUCTION})`,
      `is attributes +1 (${ABDUCTION})`,
    ]);
  });

  it('is not offered with no removed dilemma, or in a game by hand', () => {
    expect(offers(deal({ hand: [UNTAPPED], crew: [TN] }))).toEqual([]);
    const byHand = deal({ hand: [UNTAPPED], crew: [TN] }, (t) => ({ ...removed(t), opponent: undefined }));
    expect(gainOptionsOf(byHand.table, step, leeta)).toEqual([]);
  });

  it('gains the picked value until the end of the mission attempt', () => {
    const attribute = (g: GameState) =>
      attributeOf(tableReadOf(g.table).view, modifierCardOf(findInstanceAnywhere(g.table, leeta)!.instance), 'cunning');
    const plus = run(s, { type: 'useAttemptAbility', id: untapped, index: 0, targetId: leeta, gains: ['removed-dilemma:attributes'] });
    expect(attribute(plus)).toBe(attribute(s) + 1);
    expect(plus.table.discard.map((c) => c.id)).toContain(untapped);
    expect(logEntryText(plus.log.at(-1)!)).toContain(ABDUCTION);
    const skill = run(s, { type: 'useAttemptAbility', id: untapped, index: 0, targetId: leeta, gains: ['removed-dilemma:Medical'] });
    expect(timedSkillsOf(tableReadOf(skill.table).view, leeta)).toEqual(['Medical']);
    expect(skill.table.attempt!.timed!.find((t) => t.targetId === leeta)?.untilDilemma).toBeUndefined();
  });
});
