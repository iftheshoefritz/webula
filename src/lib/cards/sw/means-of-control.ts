import { toPlay } from '../../modifiers/builders';
import { hasCaptive } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { usedInAttempt, PERSONNEL_PLUS } from '../actionAbilities';

export default defineCard('Means of Control', [
  // The play requirement (#2642): the rule check warns on a play without a captive, as Coordinated Attack's does.
  modifier('To play this interrupt, you must have a captive.', PLAYED, toPlay(hasCaptive())),
  // An interrupt of the hand, offered for the whole attempt as Standard Punishment is (Glossary › attempting missions,
  // p. 16). "That captive" is a personnel of the brig, read on its printed card (`captive`, Other Important Rules ›
  // Brig and Captives, p. 13); with none there the copy has no option, so the row is not offered. Both changes last
  // until the end of the turn. The play requirement gates the offer too (#2611, `condition`).
  usedInAttempt({
    text: 'When your [Car] personnel is attempting a mission, he or she is attributes +2 and gains all skills from that captive until the end of this turn.',
    label: "Attributes +2 and a captive's skills",
    source: 'hand',
    who: [{ types: ['personnel'], affiliations: ['cardassian'] }],
    condition: hasCaptive(),
    steps: [
      { kind: 'modify', target: 'chosenPersonnel', changes: PERSONNEL_PLUS(2), until: 'turn' },
      {
        kind: 'gain',
        target: 'chosenPersonnel',
        of: { kind: 'copy', from: [{ of: { kind: 'captive', text: 'that captive' }, take: { all: ['skills'] } }] },
        until: 'turn',
      },
    ],
  }),
]);
