import { defineCard } from '../model';
import { exchangeHandForBeneath } from '../../effectSteps';
import { usedInAttempt } from '../actionAbilities';
import { ONCE_PER_DILEMMA } from '../../useLimit';

export default defineCard('Rom Professional Soldier', [
  // A "When … facing a dilemma" self row (#2921, 6d-2 of #2809), offered at the moments of the facing (Execute Orders ›
  // Facing Dilemmas, p. 11). The verb exchange with a count on one side (Glossary › exchange, p. 17): the player picks
  // two cards of the hand and an interrupt beneath their Ferenginar; the two go beneath it, the interrupt into the hand.
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, you may exchange two cards in hand with an interrupt beneath your {Ferenginar}. You may do this only once each dilemma.',
    label: 'Exchange two cards in hand',
    window: 'facingDilemma',
    limit: ONCE_PER_DILEMMA,
    steps: [exchangeHandForBeneath(2, 'Ferenginar', 'an interrupt', [{ types: ['interrupt'] }])],
  }),
]);
