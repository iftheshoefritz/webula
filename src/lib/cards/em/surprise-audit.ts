import { downloadTakes } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { personnel } from '../../tableView';

// Surprise Audit (#2600): "a [Fer] personnel".
const FER_PERSONNEL = [{ types: ['personnel'], affiliations: ['ferengi'] }];

export default defineCard('Surprise Audit', [
  // An interrupt of the hand (#2600), a "When … facing a dilemma" response, once per dilemma by the rule (Glossary ›
  // actions › Response actions, p. 15), at the moments of the facing of a space mission's dilemma: the personnel
  // facing it are the attempting ship's crew. The cost loses 5 points (Play and Draw Cards › Paying Costs, p. 8), as
  // every trigger's lost points are paid. The place takes the player's own [Fer] personnel from beneath their
  // Ferenginar into the attempting group, the crew of that ship, so he or she is aboard it and "joins the mission
  // attempt"; the dilemma's later selections read him or her. Offered only while such a personnel is there.
  triggered(
    { when: 'dilemma.action' },
    triggerRow(
      'When your personnel aboard a ship is facing a dilemma, lose 5 points to take a [Fer] personnel from beneath your {Ferenginar} and place him or her aboard that ship. That personnel joins the mission attempt.',
      'hand',
      {
        kind: 'facingDilemma',
        where: (event, { view }) =>
          personnel(view, { unstopped: true, where: (p) => p.shipId !== undefined && event.personnel.some((c) => c.id === p.id) }).length >
            0 &&
          view.missions.some(
            (m) => m.cardTitle === 'ferenginar' && m.underMission.some((c) => !c.notOwned && downloadTakes({ test: FER_PERSONNEL }, c.row)),
          ),
      },
      [
        {
          kind: 'place',
          of: {
            kind: 'pickedFromSource',
            source: { kind: 'beneathMission', title: 'Ferenginar' },
            upTo: 1,
            test: FER_PERSONNEL,
            testText: 'a [Fer] personnel',
          },
          to: { kind: 'joinsAttempt' },
        },
      ],
      { may: true, useCost: [{ kind: 'score', points: -5 }] },
    ),
  ),
]);
