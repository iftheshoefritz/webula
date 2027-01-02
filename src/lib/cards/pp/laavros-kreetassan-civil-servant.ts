import { unstoppedPersonnel } from '../../triggers/titles/aboutTo';
import { triggerRow } from '../../triggers/model';
import { killedPersonnelPasses } from '../../triggers/events/personnelRemoved';
import { triggered } from '../actionAbilities';
import { defineCard } from '../model';
import { shuffle } from '../../effectSteps';

export default defineCard('Laavros Kreetassan Civil Servant', [
  // (#2866, batch 4c-3 of #2763) A dilemma's kill: the `killed` event names the attempt in progress, the group the killed
  // personnel stood in, so "present" is this personnel unstopped in that group (Other Important Rules › Present, p. 13);
  // unstopped too, since the use stops him. The killed personnel is read from the printed card in the discard pile, and
  // the use names one of cost 4 or more when one action killed more (`eventSubject`). The download places the
  // personnel "with this personnel" (`presentWithThis`), into the attempting group, so he or she attempts with the
  // unstopped personnel of that group (`attemptingCards`): "That personnel joins the mission attempt" needs no step.
  // A place is not a play (Glossary › play and place, p. 18). The deck shuffles after it (Play and Draw Cards ›
  // Download, p. 9).
  triggered(
    { when: 'killed' },
    triggerRow(
      'When a personnel present who has a cost of 4 or more is killed by a dilemma, you may stop this personnel to download a personnel of the same affiliation as that killed personnel and place him or her with this personnel. That personnel joins the mission attempt.',
      'table',
      {
        kind: 'killed',
        byDilemma: true,
        where: (event, context) => {
          const at = event.attempt;
          const self = unstoppedPersonnel(context.view, context.source?.id);
          return (
            !!at &&
            !!self &&
            self.missionIndex === at.missionIndex &&
            self.shipId === at.shipId &&
            killedPersonnelPasses([{ types: ['personnel'], costAtLeast: 4 }])(event, context)
          );
        },
      },
      [
        {
          kind: 'download',
          of: {
            kind: 'test',
            test: [{ types: ['personnel'] }],
            testText: 'a personnel of the same affiliation as that killed personnel',
            sameAffiliationAsSubject: true,
          },
          upTo: 1,
          to: { kind: 'presentWithThis' },
          may: true,
        },
        shuffle(),
      ],
      { may: true, useCost: [{ kind: 'stop', of: { kind: 'thisCard' } }] },
    ),
  ),
]);
