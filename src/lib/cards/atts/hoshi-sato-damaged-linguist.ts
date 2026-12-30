import { defineCard } from '../model';
import { presentWithSource } from '../../triggers/titles/aboutTo';
import { hasWord } from '../../modifiers/words';
import { personnel } from '../../tableView';
import { triggered } from '../actionAbilities';
import { triggerRow } from '../../triggers/model';

export default defineCard('Hoshi Sato Damaged Linguist', [
  // (#2949) Step 1.b of the attempt, "your personnel begin a mission attempt" (Glossary › attempting missions, p. 16):
  // offered while she is among the attempting personnel at a mission whose regions hold Delphic Expanse, with a
  // non-Human present with her (Other Important Rules › Present, p. 13). The use names that personnel
  // (`presentSubject` of `notSpecies`), and she gains one of his or her skills, the player's pick, until the end of the
  // attempt (`Attempt.timed`).
  triggered(
    { when: 'attempt.begins' },
    triggerRow(
      'When this personnel begins a mission attempt at a Region: Delphic Expanse mission, she may gain a skill from a non-Human present until the end of the mission attempt.',
      'table',
      {
        kind: 'attemptStarted',
        where: (event, { view, source }) =>
          !!source &&
          event.personnel.includes(source.id) &&
          !!view.missions[event.missionIndex]?.regions.includes('delphic expanse') &&
          personnel(view, { unstopped: true }).some((p) => presentWithSource(view, source, p.id) && !hasWord(p.row?.species, 'human')),
      },
      [
        {
          kind: 'modify',
          of: { kind: 'thisCard' },
          changes: {},
          gainsSkillOf: { kind: 'presentSubject', test: [{ types: ['personnel'], notSpecies: ['human'] }] },
          until: 'attempt',
          text: 'gain a skill from a non-Human present until the end of the mission attempt',
        },
      ],
      { may: true },
    ),
  ),
]);
