// Issue #2005: the trigger offers read their rows by the step of each event (`triggerRowsAt`), through the opener of
// each row's ability in the card definitions. A row whose opener names another step than its event's would never be
// offered, so every row must be reached at the step of its event, `STEP_OF_EVENT`.
import { spanOfAttemptAbility } from '../../app/decks/practice/attemptAbilities';
import { ATTEMPT_ABILITIES, windowOf } from '../../lib/attemptAbilities';
import { STEP_OF_EVENT, TRIGGER_ROWS, triggerRowsAtStep, triggerRowsFor, type GameEventKind } from '../../lib/triggers';

const KINDS = [...new Set(TRIGGER_ROWS.map((r) => r.event.kind))] as GameEventKind[];

describe('the trigger rows by step (#2005)', () => {
  it.each(KINDS)('reaches every row of %s at the step of its event', (kind) => {
    const at = triggerRowsAtStep(STEP_OF_EVENT[kind], kind);
    expect(at.map((r) => r.title)).toEqual(triggerRowsFor(kind).map((r) => r.title));
  });
});

describe('the spans of the attempt abilities (#2005)', () => {
  it("opens each attempt ability during the span of its row's window", () => {
    const wrong = ATTEMPT_ABILITIES.filter(
      (a) => spanOfAttemptAbility(a) !== (windowOf(a) === 'facingDilemma' ? 'facingDilemma' : 'attemptingMission'),
    );
    expect(wrong.map((a) => `${a.title} ${a.index}`)).toEqual([]);
    expect(ATTEMPT_ABILITIES.length).toBeGreaterThan(0);
  });
});
