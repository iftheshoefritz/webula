import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { PileAttempt, PilePersonnel, PileResult } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { REGISTRY, modelOf } from '../../../../lib/dilemmaBot/pile/registry';
import { pileAttemptOf, PileTableInput } from '../../../../lib/dilemmaBot/pile/tableAttempt';
import { pileTableInputOf } from '../../../../app/decks/practice/attempt';
import { dealBotFixture } from '../../../fixtures/botFixtureTables';

jest.mock('posthog-js', () => ({ capture: jest.fn() }));

// Issue #2460: Compromised Tactics reads the personnel the bot commands but does not own.

const levels = (skills: Record<string, number>) => BOT_SKILLS.map((s) => skills[s] ?? 0);

function person(name: string, skills: Record<string, number> = {}): PilePersonnel {
  return {
    name,
    cost: 3,
    attrs: [5, 5, 5],
    skills: levels(skills),
    species: ['human'],
    affiliation: 'federation',
    skillDots: Object.keys(skills).length,
    hologram: false,
    printed: { skills: levels(skills), attrs: [5, 5, 5] },
  };
}

function attemptOf(personnel: PilePersonnel[], botCommanded?: PileAttempt['botCommanded']): PileAttempt {
  return {
    personnel,
    requirements: parseRequirementBranches('Cunning>0')!,
    mission: { kind: 'planet', points: 35, span: 2, nebula: false },
    table: {
      headquarters: 1,
      completedMissions: 0,
      completedSpaceMission: false,
      handSize: 7,
      handHasCunning7Or11: false,
      discardCopiesMax: 0,
      missionSkills: [],
      underMission: [],
      turn: 1,
    },
    ...(botCommanded ? { botCommanded } : {}),
  };
}

const TACTICS = 'Compromised Tactics';
const play = (attempt: PileAttempt, titles = [TACTICS]): PileResult =>
  playPileStack(
    attempt,
    titles.map((t) => REGISTRY.get(t)!),
    seededRandom(1),
  );
const labelsOf = (r: PileResult) => r.labels.filter((l) => l.title === TACTICS).map((l) => l.label);
const commanded = (title: string, skills: Record<string, number>) => ({ title, skills: levels(skills) });

describe('Compromised Tactics', () => {
  it('has a model in the registry', () => {
    expect(modelOf(TACTICS)?.title).toBe(TACTICS);
  });

  it('stops only the copies when the group has the skills of the chosen personnel', () => {
    const group = [person('Kirk', { leadership: 1 }), person('Spock', { science: 2 }), person('Kirk', { leadership: 1 })];
    const result = play(attemptOf(group, [commanded('Kirk', { science: 2 })]));
    expect(result.stopped).toBe(2);
    expect(labelsOf(result)).toEqual(['Chose Kirk']);
  });

  it('stops every personnel when the group lacks the skills', () => {
    const group = [person('A', { leadership: 1 }), person('B', { science: 1 })];
    const result = play(attemptOf(group, [commanded('Kirk', { science: 2 })]));
    expect(result.stopped).toBe(2);
    expect(labelsOf(result)).toEqual(['Chose Kirk']);
  });

  it('stops the copies before the check, so their skills do not meet it', () => {
    const group = [person('Kirk', { leadership: 1 }), person('B', { science: 1 })];
    const result = play(attemptOf(group, [commanded('Kirk', { leadership: 1 })]));
    expect(result.stopped).toBe(2);
  });

  it.each([
    ['empty', []],
    ['absent', undefined],
  ])('has no effect when the bot commands no personnel (%s)', (_, botCommanded) => {
    const result = play(attemptOf([person('A'), person('B')], botCommanded));
    expect(result.stopped).toBe(0);
    expect(labelsOf(result)).toEqual([]);
  });

  it('chooses the personnel that stops everyone, then the one with the most copies', () => {
    const group = [
      person('Kirk', { science: 1 }),
      person('Kirk', { science: 1 }),
      person('Spock', { science: 1 }),
      person('C', { science: 1 }),
    ];
    // Kirk has two copies, but the group keeps Science without them; Spock's Medical stops everyone.
    const all = play(attemptOf(group, [commanded('Kirk', { science: 1 }), commanded('Spock', { medical: 1 })]));
    expect(labelsOf(all)).toEqual(['Chose Spock']);
    expect(all.stopped).toBe(4);
    // Neither stops everyone: Kirk has more copies.
    const most = play(attemptOf(group, [commanded('Spock', { science: 1 }), commanded('Kirk', { science: 1 })]));
    expect(labelsOf(most)).toEqual(['Chose Kirk']);
    expect(most.stopped).toBe(2);
  });

  it('counts the personnel a Space Seed earlier in the stack took command of', () => {
    // Space Seed takes two of the three; the copy left is stopped.
    const group = [person('Kirk', { honor: 1 }), person('Kirk', { honor: 1 }), person('Kirk', { honor: 1 })];
    const result = play(attemptOf(group), ['Space Seed', TACTICS]);
    expect(result.commanded).toBe(2);
    expect(result.stopped).toBe(1);
    expect(labelsOf(result)).toEqual(['Chose Kirk']);
  });
});

describe('the bot commanded personnel of the pile input (#2460)', () => {
  const base: PileTableInput = {
    cards: [],
    mission: { type: 'mission', name: 'm', originalName: 'M', missiontype: 'p', skills: 'Physics' },
    placedOn: [],
    underMission: [],
    missions: [],
    hand: [],
    discard: [],
    turn: 1,
  };

  it('maps the personnel rows to their titles and printed skills, and leaves out the rest', () => {
    const { attempt } = pileAttemptOf({
      ...base,
      botCommanded: [
        { type: 'personnel', name: 'kirk', originalName: 'Kirk', skills: '2 Navigation, Leadership' },
        { type: 'equipment', name: 'tricorder', originalName: 'Tricorder' },
      ],
    });
    expect(attempt.botCommanded).toEqual([commanded('Kirk', { navigation: 2, leadership: 1 })]);
    expect('botCommanded' in pileAttemptOf(base).attempt).toBe(false);
  });

  it("fills it from the table's player-owned cards the bot commands", () => {
    const table = dealBotFixture();
    const card = table.drawDeck.find((c) => c.card?.type === 'personnel')!;
    const botOwned = { ...card, id: 'bot-owned', owner: 'bot' as const };
    const input = pileTableInputOf({ ...table, botCommanded: [card, botOwned] }, 0);
    expect(input.botCommanded).toEqual([card.card]);
    expect('botCommanded' in pileTableInputOf(table, 0)).toBe(false);
  });
});
