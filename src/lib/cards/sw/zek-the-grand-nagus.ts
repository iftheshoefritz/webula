import { drawIfPicked, type DownloadTest } from '../../effectSteps';
import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

// Zek The Grand Nagus (#3042): "a [Fer] personnel".
const FER_PERSONNEL: DownloadTest[] = [{ types: ['personnel'], affiliations: ['ferengi'] }];

export default defineCard('Zek The Grand Nagus', [
  // (#3042) The reveal leaves the card on top of the deck (Glossary › reveal, p. 19) and is the stage's pick: the draw
  // takes it while it is a [Fer] personnel ("Ferengi", an affiliation, #2739), and otherwise the place puts it beneath
  // the player's first Ferenginar (`unlessPicked`). With no Ferenginar it stays on top.
  ordered({
    text: 'Stop this card to reveal the top card of your deck. If it is a [Fer] personnel, draw it; otherwise, place it beneath your {Ferenginar}.',
    cost: [{ kind: 'stop', of: { kind: 'thisCard' } }],
    steps: [
      { kind: 'reveal', of: { kind: 'drawDeckTop', count: 1 } },
      drawIfPicked(FER_PERSONNEL, 1),
      {
        kind: 'place',
        of: { kind: 'drawDeckTop', count: 1 },
        to: { kind: 'beneathMission', title: 'Ferenginar' },
        unlessPicked: FER_PERSONNEL,
      },
    ],
  }),
]);
