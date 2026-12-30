import { mayCostModel } from '../../costModels/titles/mayCost';
import { defineCard } from '../model';
import { costAction } from '../costAbilities';

export default defineCard('Ronald Tracey Delusional Captain', [
  costAction('You may play this personnel at cost +1 to download a non-Artifact equipment.', mayCostModel(1, 'Download an equipment')),
]);
