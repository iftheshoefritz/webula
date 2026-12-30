import { exchangePresentWithAnotherMission } from '../../effectSteps';
import { usedInAttempt } from '../actionAbilities';
import { ONCE_EACH_TURN } from '../../useLimit';
import { defineCard } from '../model';

export default defineCard('Akorem Laan Misguided Mystic', [
  // A "When … facing a dilemma" self row (#2921, 6d-2 of #2809), offered at the moments of the facing as Mardel
  // Overseer's is (Execute Orders › Facing Dilemmas, p. 11). The discard of a Prophet card is the cost, what comes
  // before "to" (Glossary › actions, p. 15). The verb exchange (Glossary › exchange, p. 17): one offer per [Baj]
  // personnel present, himself too, the player's pick of a [Baj] personnel at another mission; [Baj] is the
  // affiliation (#2739). The incoming one joins the attempt, and what the faced dilemma was about to do to the
  // original is transferred to it.
  usedInAttempt({
    text: 'When this personnel is facing a dilemma, you may discard a Prophet card from hand to exchange one of your [Baj] personnel present with your [Baj] personnel at another mission. You may do this only once each turn.',
    label: 'Exchange a [Baj] personnel',
    window: 'facingDilemma',
    limit: ONCE_EACH_TURN,
    cost: [{ kind: 'discard', of: { kind: 'fromHand', count: 1, test: [{ keywords: ['prophet'] }], text: 'a Prophet card' } }],
    steps: [exchangePresentWithAnotherMission('bajoran')],
  }),
]);
