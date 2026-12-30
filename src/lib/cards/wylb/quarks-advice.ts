import { toPlay } from '../../modifiers/builders';
import { commands } from '../../tableView';
import { defineCard } from '../model';
import { modifier, PLAYED } from '../modifierAbilities';
import { resolvedAs } from '../effectAbilities';
import { download, shuffle } from '../../effectSteps';

export default defineCard("Quark's Advice", [
  // The play requirement warns, as Levin's "if you command {Ferenginar}" reads it: a mission of that card title.
  modifier(
    'To play this event, you must command {Ferenginar}.',
    PLAYED,
    toPlay(commands({ of: 'missions', titled: 'Ferenginar' }, '{Ferenginar}', { text: 'you must command {Ferenginar}' })),
  ),
  // "Download a card and place it beneath your Ferenginar." (#2538) Any card of the draw deck, beneath the first slot
  // of the player's mission titled Ferenginar, as Oo-mox's place (`placeDownloaded`). With no Ferenginar the download
  // has no destination and the player ends the stage (Glossary › actions › Effects, p. 15: "ignore the rest"). The
  // stage shuffles the deck (Play and Draw Cards › Important Game Terms, p. 9). The resolve sends the event to the
  // discard pile.
  resolvedAs('Download a card and place it beneath your Ferenginar. Destroy this event.', [
    { ...download(1, 'a card', [{}]), to: { kind: 'beneathMission', title: 'Ferenginar' } },
    shuffle(),
  ]),
]);
