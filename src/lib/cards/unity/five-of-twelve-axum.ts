import { defineCard } from '../model';
import { playDownload } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';
import { borgSkillLoss } from '../modifierAbilities';

export default defineCard('Five of Twelve Axum', [
  whenPlayed('When you play this personnel, you may download a Dissident.', playDownload('a Dissident', { keywords: ['dissident'] })),
  borgSkillLoss('While you command a [Bor] non-Dissident personnel, this personnel loses all of his skills and his next ability.', true),
]);
