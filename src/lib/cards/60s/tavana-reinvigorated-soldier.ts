import { defineCard } from '../model';
import { playDownload, titled } from '../../playModels/rows';
import { whenPlayed } from '../effectAbilities';

export default defineCard('Tavana Reinvigorated Soldier', [
  whenPlayed(
    "When you play this personnel, you may download {The Warrior's Anthem}.",
    playDownload("The Warrior's Anthem", titled("The Warrior's Anthem")),
  ),
]);
