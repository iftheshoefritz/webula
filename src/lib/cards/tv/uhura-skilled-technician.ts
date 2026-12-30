import { defineCard } from '../model';
import { costAction } from '../costAbilities';
import { mayCostModel } from '../../costModels/titles/mayCost';

export default defineCard('Uhura Skilled Technician', [
  costAction(
    'You may play this personnel at cost +2 to choose one: download an interrupt; or take an interrupt from your discard pile and shuffle it into your deck.',
    mayCostModel(2, 'Get an interrupt'),
  ),
]);
