import { triggerRow } from '../../triggers/model';
import { triggered, PERSONNEL_PLUS } from '../actionAbilities';
import { defineCard } from '../model';

export default defineCard('Seska Cardassian Agent', [
  // (#2975) "uses a skill" with no "to complete a mission", as Tolian Soran's (`sw/tolian-soran-renegade-scientist.ts`): the table records the users of a
  // skill at a completion alone (`cover: 'user'`), so a use at a dilemma's requirement is not heard. Mandatory. A
  // personnel with both skills loses 1, not 2 (one `modify`, two tests).
  triggered(
    { when: 'mission.completed' },
    triggerRow(
      'When this personnel uses a skill, your [Fed] Leadership personnel and your [Fed] Officer personnel are attributes -1 until the end of the turn.',
      'table',
      { kind: 'missionCompleted', cover: 'user' },
      [
        {
          kind: 'modify',
          of: {
            kind: 'commandedPersonnel',
            test: [
              { types: ['personnel'], affiliations: ['federation'], skills: ['leadership'] },
              { types: ['personnel'], affiliations: ['federation'], skills: ['officer'] },
            ],
          },
          changes: PERSONNEL_PLUS(-1),
          text: 'your [Fed] Leadership personnel and your [Fed] Officer personnel are attributes -1 until the end of the turn',
        },
      ],
    ),
  ),
]);
