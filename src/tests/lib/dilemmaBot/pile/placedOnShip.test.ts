import { BOT_SKILLS, parseRequirementBranches } from '../../../../lib/dilemmaBot/requirements';
import { seededRandom } from '../../../../lib/dilemmaBot/simulator';
import { DilemmaModel, PileAttempt, PilePersonnel, PileTable } from '../../../../lib/dilemmaBot/pile/model';
import { playPileStack } from '../../../../lib/dilemmaBot/pile/play';
import { modelOf } from '../../../../lib/dilemmaBot/pile/registry';
import { pileFaceHooksOf } from '../../../../lib/dilemmaBot/pile/resolve';
import { pileAttemptOf, PileTableInput } from '../../../../lib/dilemmaBot/pile/tableAttempt';
import { LAB_TABLE } from '../../../../lib/dilemmaBot/pile/labAttempt';

// Quantum Filament (#2187): "Unless you have 2 Astrometrics and 2 Navigation or 2 Engineer, Science, and Shields>8,
// this dilemma is placed on your ship. Damage - When your personnel aboard this ship are about to face a dilemma,
// randomly select one of them to be stopped."

const FILAMENT = modelOf('Quantum Filament')!;

function person(name: string, skills: Record<string, number> = {}): PilePersonnel {
  const levels = BOT_SKILLS.map((s) => skills[s] ?? 0);
  return {
    name,
    cost: 2,
    attrs: [5, 5, 5],
    skills: levels,
    species: ['human'],
    affiliation: 'federation',
    skillDots: Object.keys(skills).length,
    hologram: false,
    printed: { skills: levels.slice(), attrs: [5, 5, 5] },
  };
}

const crew = () => [person('A'), person('B'), person('C'), person('D')];

const spaceAttempt = (onShip: string[] = [], personnel = crew(), shields = 7): PileAttempt => ({
  personnel,
  requirements: parseRequirementBranches('Cunning>0')!,
  mission: { kind: 'space', points: 35, span: 2, nebula: false },
  ship: { name: 'Invented Ship', range: 8, weapons: 7, shields },
  table: { ...LAB_TABLE, onShip } as PileTable,
  choice: 'best',
});

// A dilemma that does nothing, so every stop of the play is the filament's.
const QUIET: DilemmaModel = {
  title: 'Invented Quiet',
  kind: 'dual',
  printedCost: 0,
  family: 'own',
  status: 'play',
  goesUnder: true,
  play: () => {},
};

const play = (attempt: PileAttempt, stack: DilemmaModel[]) =>
  playPileStack(attempt, stack, seededRandom(3), undefined, 0, { effects: () => {} });

describe('Quantum Filament (#2187)', () => {
  it('is placed on the ship when the unless fails, and not when it holds', () => {
    expect(play(spaceAttempt(), [FILAMENT]).notUnder).toBe(1);
    const astrometrics = [person('A', { astrometrics: 2, navigation: 2 }), person('B')];
    expect(play(spaceAttempt([], astrometrics), [FILAMENT]).notUnder ?? 0).toBe(0);
    const engineers = [person('A', { engineer: 2, science: 1 }), person('B')];
    expect(play(spaceAttempt([], engineers, 9), [FILAMENT]).notUnder ?? 0).toBe(0);
    // Shields>8 is not met: the second branch fails.
    expect(play(spaceAttempt([], engineers, 8), [FILAMENT]).notUnder).toBe(1);
  });

  it('on the attempting ship, stops one random personnel before each dilemma, one per copy', () => {
    expect(play(spaceAttempt(), [QUIET, QUIET]).stopped).toBe(0);
    expect(play(spaceAttempt(['Quantum Filament']), [QUIET, QUIET]).stopped).toBe(2);
    expect(play(spaceAttempt(['Quantum Filament', 'Quantum Filament']), [QUIET]).stopped).toBe(2);
  });

  it('placed by the stack, it stops a personnel before each later dilemma', () => {
    expect(play(spaceAttempt(), [FILAMENT, QUIET, QUIET]).stopped).toBe(2);
  });

  it('gives its stops to the table at 3.g, rolled by the page, named by the filament', () => {
    // A second Quantum Filament revealed with one already on the ship: the one on the ship stops a personnel first.
    const hooks = pileFaceHooksOf({ originalName: 'Quantum Filament' } as never, spaceAttempt(['Quantum Filament']), {
      personnelIds: ['a', 'b', 'c', 'd'],
      rand: seededRandom(5),
    });
    expect(hooks).toHaveLength(1);
    expect(hooks[0].by).toBe('Quantum Filament');
    expect(hooks[0].ids).toHaveLength(1);
    expect(['a', 'b', 'c', 'd']).toContain(hooks[0].ids[0]);
  });

  it("does not act at a planet attempt: the table passes the ship's dilemmas only at a space mission", () => {
    const input = (missiontype: string): PileTableInput => ({
      cards: [],
      mission: { missiontype, skills: 'Cunning>0' } as never,
      ship: { originalName: 'Invented Ship', shields: 7 } as never,
      placedOn: [],
      placedOnShip: [{ originalName: 'Quantum Filament' } as never],
      underMission: [],
      missions: [],
      hand: [],
      discard: [],
      turn: 1,
    });
    expect(pileAttemptOf(input('s')).attempt.table.onShip).toEqual(['Quantum Filament']);
    expect(pileAttemptOf(input('p')).attempt.table.onShip).toBeUndefined();
  });
});
