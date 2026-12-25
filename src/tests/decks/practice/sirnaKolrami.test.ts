// Issue #2826 (batch 14b of #2773): "While facing a dilemma, a personnel present may lose all of his or her skills until
// the end of that dilemma. You may do this only once each turn." The verb lose of Lingering Grief (#2562), with no cost.
import { deckFromTsv, extractDrawDeck } from '../../../app/decks/deckBuilderUtils';
import { facingDilemmaOffersOf } from '../../../app/decks/practice/attemptAbilities';
import { gameReducer } from '../../../app/decks/practice/game/gameReducer';
import { initialGameState, type GameState } from '../../../app/decks/practice/game/state';
import { logEntryText } from '../../../app/decks/practice/gameLogText';
import { tableReadOf } from '../../../app/decks/practice/tableView';
import { timedSkillLossOf } from '../../../lib/modifiers';
import { cardData, dealRevealFixtureWithDeck } from '../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

const SIRNA = 'Sirna Kolrami Famed Strategist';

describe('Sirna Kolrami Famed Strategist (#2826)', () => {
  const crew = extractDrawDeck(deckFromTsv([SIRNA, 'Saavik Protegee'].map((n) => `1\t${n}`).join('\n'), cardData));
  const s = initialGameState(dealRevealFixtureWithDeck('bot-drills', false, { crew }).table);
  const idOf = (name: string) =>
    s.table.missions.flatMap((m) => m.ships.flatMap((sh) => sh.crew ?? [])).find((c) => c.card?.originalName === name && !c.stopped)!.id;
  const offers = (g: GameState) => facingDilemmaOffersOf(g).filter((o) => o.name.startsWith('Sirna'));
  const sirna = idOf(SIRNA);
  const saavik = idOf('Saavik Protegee');

  it('is offered for each personnel facing the dilemma, himself too', () => {
    expect(offers(s).map((o) => o.targetId)).toEqual(expect.arrayContaining([sirna, saavik]));
  });

  it.each([
    ['another personnel', saavik, 'Saavik Protegee'],
    ['himself', sirna, 'itself'],
  ])('makes %s lose all skills, once each turn', (_, targetId, name) => {
    const used = gameReducer(s, { type: 'useAttemptAbility', id: sirna, index: 0, targetId, ids: [] });
    expect(timedSkillLossOf(tableReadOf(used.table).view, targetId)).toBe(true);
    expect(logEntryText(used.log.at(-1)!)).toContain(`made ${name} lose all skills until the end of Bynars' Password`);
    expect(offers(used)).toEqual([]);
  });
});
