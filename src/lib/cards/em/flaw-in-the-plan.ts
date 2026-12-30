import { defineCard } from '../model';
import { ordered } from '../effectAbilities';

export default defineCard('Flaw in the Plan', [
  // An interrupt's order (#2696), used from the hand: its use plays it (Rulebook v4, 2. Execute Orders, p. 10). "Kill
  // four" is no "up to": the player picks four of the personnel they command and own, stopped ones too, or each when
  // fewer (Glossary › actions › Effects, p. 15), never one they command but do not own (Play and Draw Cards ›
  // Important Game Terms, p. 9). "When an opponent plays a personnel or places a personnel from hand on a headquarters
  // mission, discard three unique personnel from hand to kill that personnel." stays unmodelled (#2440): it needs an
  // opponent's play.
  ordered({
    text: 'Kill four personnel you own.',
    cost: [],
    steps: [
      {
        kind: 'kill',
        of: { kind: 'picked', upTo: 4, test: [{ types: ['personnel'] }], testText: 'personnel you own', exactly: true, owned: true },
      },
    ],
  }),
]);
