import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { plusTwoPerPlanet } from '../../costModels/titles/missionCount';
import { download, shuffle } from '../../effectSteps';
import { triggerRow } from '../../triggers/model';
import { triggered } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';

export default defineCard('William Telfer Misguided Hypochondriac', [
  costAction(
    'When you play this personnel, he is cost +2 for each planet mission you command.',
    plusTwoPerPlanet('William Telfer Misguided Hypochondriac', 'William Telfer'),
  ),
  // (#2976) A "While … facing a dilemma" row of his own (`self`): the source is one of the unstopped personnel the
  // event lists as facing it, so it is offered at the moments of the facing (7. Execute Orders › Facing Dilemmas,
  // p. 11), once each turn. The lost points are the cost, before "to" (Glossary › actions, p. 15); the download takes an
  // interrupt into the hand and shuffles the deck (Play and Draw Cards › Important Game Terms, p. 9).
  triggered(
    { while: 'personnelFacing', during: 'facingDilemma' },
    triggerRow(
      'While this personnel is facing a dilemma, you may lose 5 points to download an interrupt. You may do this only once each turn.',
      'self',
      { kind: 'facingDilemma' },
      [download(1, 'an interrupt', [{ types: ['interrupt'] }]), shuffle()],
      { may: true, useCost: [{ kind: 'score', points: -5 }], limit: ONCE_EACH_TURN },
    ),
  ),
]);
