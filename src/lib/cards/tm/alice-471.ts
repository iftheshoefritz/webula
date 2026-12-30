import { chooseOne } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { defineCard } from '../model';

export default defineCard('Alice 471', [
  // A mandatory response of the table to a dilemma's pending stop of herself (#2865, batch 4c-2 of #2763), while she is
  // unstopped, not a prevent: revealed Androids save her from the kill, and the stop then happens. "Some response
  // actions are mandatory. These are written without the word "may"" (Glossary › actions › Response actions, p. 15):
  // the "may" is the choice between the two clauses, one option each (`OptionCost`), so with fewer than three Androids
  // in the hand only the kill is offered.
  triggered(
    { when: 'dilemma.action' },
    triggerRow(
      'When this personnel is about to be stopped by a dilemma, you may reveal three Androids from hand. If you do not, kill this personnel.',
      'table',
      {
        kind: 'aboutTo',
        byDilemma: true,
        self: true,
        where: (event, { view, source }) => event.op === 'stop' && !!unstoppedPersonnel(view, source?.id),
      },
      [
        chooseOne(
          {
            text: 'reveal three Androids from hand',
            cost: [
              {
                kind: 'reveal',
                of: { kind: 'fromHand', count: 3, test: [{ types: ['personnel'], species: ['android'] }], text: 'three Androids' },
              },
            ],
            steps: [],
          },
          { text: 'kill this personnel', cost: [{ kind: 'kill', of: { kind: 'thisCard' } }], steps: [] },
        ),
      ],
    ),
  ),
]);
