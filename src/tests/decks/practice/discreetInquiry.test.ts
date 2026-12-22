// Issue #2665 (18a-2 of #2361): Discreet Inquiry, an interrupt of the hand used "when your [Fed][DS9] personnel is
// attempting a mission" ("(When/While) . . . is attempting a mission" triggers may be used until the end of the mission
// attempt, Rulebook v4, Glossary › attempting missions, p. 16). Its cost reveals a personnel from hand, which stays there:
// "after you reveal a card, it returns to the location it was revealed from" (Glossary › reveal, p. 19). The cards are
// read from the card data, on `?fixture=bot-drills` (an attempt at Bilana System, with Bynars' Password revealed).
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import {
  attemptAbilitiesOf,
  deferredGain,
  deferredGainPrompt,
  gainOptionLabel,
  gainOptionsOf,
} from '../../../app/decks/practice/attemptAbilities';
import { costCandidates } from '../../../app/decks/practice/orders';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameAction, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { type CardInstance } from '../../../app/decks/practice/tableReducer';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { ATTEMPT_ABILITIES, attemptAbilityRowValid, gainStepsOf } from '../../../lib/attemptAbilities';
import { costStepWords, stepNeedsPick } from '../../../lib/costSteps';
import { timedSkillsOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const TITLE = 'Discreet Inquiry';
const rowsOf = (...names: string[]) => extractDrawDeck(deckFromTsv(names.map((n) => `1\t${n}`).join('\n'), cardData));

const deal = (cards: { crew?: string[]; hand?: string[] }): GameState => {
  const { table } = dealRevealFixtureWithDeck('bot-drills', false, {
    ...(cards.crew ? { crew: rowsOf(...cards.crew) } : {}),
    ...(cards.hand ? { hand: rowsOf(...cards.hand) } : {}),
  });
  return initialGameState(table);
};
const run = (s: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, s);
const find = (cards: CardInstance[], name: string) => cards.find((c) => c.card?.originalName === name)!;
const inPlay = (s: GameState, name: string) => {
  const ship = s.table.missions[s.table.attempt!.missionIndex].ships.find((sh) => sh.id === s.table.attempt!.shipId)!;
  return find(ship.crew ?? [], name);
};
const offersOf = (s: GameState) => attemptAbilitiesOf(s).filter((o) => o.name.startsWith(TITLE));
const skillsGained = (s: GameState, id: string) => timedSkillsOf(tableReadOf(s.table).view, id);
const row = () => ATTEMPT_ABILITIES.find((a) => a.title === TITLE)!;

describe('Discreet Inquiry (#2665)', () => {
  // "When your [Fed][DS9] personnel is attempting a mission, reveal a personnel from hand to make him or her gain one of
  // the revealed personnel's skills until the end of that mission attempt. Place the revealed personnel on top of your
  // deck."
  const s = deal({ crew: ['Michael Eddington Traitor to Starfleet', 'Saavik Protegee'], hand: [TITLE, 'Saavik Protegee'] });
  const eddington = inPlay(s, 'Michael Eddington Traitor to Starfleet').id;
  const crewSaavik = inPlay(s, 'Saavik Protegee').id;
  const inquiry = find(s.table.hand, TITLE).id;
  const revealed = find(s.table.hand, 'Saavik Protegee').id;

  it('quotes its text, an interrupt of the hand while attempting', () => {
    const text = cardData.find((r) => r.originalName === TITLE)!.gametext;
    expect(text).toContain(row().text.toLowerCase());
    expect(row()).toMatchObject({ window: 'attempting', source: 'hand' });
    expect(attemptAbilityRowValid(row())).toBe(true);
  });

  it('is offered for a [Fed][DS9] personnel only, with a personnel in hand', () => {
    const targets = offersOf(s).map((o) => o.targetId);
    expect(targets).toContain(eddington);
    expect(targets).not.toContain(crewSaavik);
    const none = deal({ crew: ['Michael Eddington Traitor to Starfleet'], hand: [TITLE] });
    const step = row().cost![0];
    expect(stepNeedsPick(step)).toBe(true);
    expect(costStepWords(step)).toEqual({ task: 'Reveal a personnel from your hand', action: 'Reveal' });
    // The interrupt itself is no candidate; with no other personnel in hand there is nothing to reveal.
    expect(costCandidates(none.table, step, find(none.table.hand, TITLE).id).map((c) => c.id)).toEqual([]);
    expect(costCandidates(s.table, step, inquiry).map((c) => c.id)).toEqual([revealed]);
  });

  it("offers the revealed personnel's skills once the cost is paid", () => {
    const gain = gainStepsOf(row())[0];
    expect(deferredGain(gain)).toBe(true);
    const options = gainOptionsOf(s.table, gain, eddington, [revealed], inquiry);
    expect(options.map((o) => o.key)).toEqual(['skill:Law', 'skill:Leadership', 'skill:Navigation', 'skill:Officer']);
    // What the panel reads out: the skill by name, not its key, and the revealed personnel.
    expect(options.map(gainOptionLabel)).toEqual(['Law', 'Leadership', 'Navigation', 'Officer']);
    expect(deferredGainPrompt(gain, TITLE, 'Michael Eddington')).toBe('Choose a skill of the revealed personnel for Michael Eddington');
  });

  it('gives the picked skill until the end of the attempt and places the revealed personnel on top of the deck', () => {
    const used = run(s, { type: 'useAttemptAbility', id: inquiry, index: 0, targetId: eddington, gains: ['skill:Law'], ids: [revealed] });
    expect(skillsGained(used, eddington)).toEqual(['Law']);
    expect(used.table.drawDeck[0].id).toBe(revealed);
    expect(used.table.hand.map((c) => c.id)).not.toContain(revealed);
    expect(used.table.hand.map((c) => c.id)).not.toContain(inquiry);
    expect(used.table.discard.map((c) => c.id)).toContain(inquiry);
    expect(logEntryText(used.log.at(-1)!)).toBe(
      'Discreet Inquiry: played it, revealed Saavik Protegee from the hand, made Michael Eddington Traitor to Starfleet gain Law (from Saavik Protegee) until the end of this mission attempt, placed Saavik Protegee on top of the draw deck',
    );
    // The gain ends with the attempt.
    const ended = run(used, { type: 'endAttempt' } as GameAction);
    expect(skillsGained(ended, eddington)).toEqual([]);
  });

  it('refuses a skill the revealed personnel lacks, and a reveal of no personnel', () => {
    expect(
      run(s, { type: 'useAttemptAbility', id: inquiry, index: 0, targetId: eddington, gains: ['skill:Treachery'], ids: [revealed] }),
    ).toBe(s);
    expect(run(s, { type: 'useAttemptAbility', id: inquiry, index: 0, targetId: eddington, gains: ['skill:Law'], ids: [] })).toBe(s);
  });
});
