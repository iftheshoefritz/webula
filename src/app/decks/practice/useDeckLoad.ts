import { useState, useRef, useEffect } from 'react';
import { DeckList } from '../../../types';
import { type BotPileInfo, type BotPileChoice, CHULA_BOT_PILE_ID, botPileDeckOf } from '../../../lib/dilemmaBot/botPiles';
import { usePracticeDrive } from './usePracticeDrive';
import { useBotPiles } from './useBotPiles';
import { useOfflineDecks, type OfflineDeck, type OfflineBotPile, botGameDeck, sameDeckRecord } from './offlineDecks';
import { useOnline, isBrowserOnline } from './useOnline';
import {
  AttemptPhase,
  createCardInstances,
  TableAction,
  tableReducer,
  initialTableState,
  FIXTURE_SHIP_SLOT,
  CardInstance,
  TableState,
} from './tableReducer';
import {
  extractDrawDeck,
  shuffleArray,
  withBackImageFiles,
  extractMissions,
  extractDilemmas,
  isDeckEmpty,
  missingCardsOf,
  deckFromTsv,
  missingInPiles,
  mergeDeckPiles,
  cardPileFor,
} from '../deckBuilderUtils';
import { fixtureBotLabelAttempt, fixtureAttempt, fixtureAttemptPlacedOn, fixtureAttemptStack } from './attempt';
import { withShuffleOrders } from './game/withShuffleOrders';
import { PRACTICE_ABOUT_TO_FAIL_CREW, RESOLVING_FIXTURE_EVENT } from '../../../lib/practiceDeck';
import { cardTitleOf } from '../../../lib/cardTitle';
import { cardDisplayName } from '../../../lib/cardCount';
import { editDeckDestination, navigateTo, offlineEditDestination, type EditDeckDestination } from './editCurrentDeck';
import { EDIT_DECK_HANDOFF_KEY, type EditDeckHandoff } from '../../../hooks/useDriveSync';
import { fingerprint } from './savedGame';
import { isPublicDeckId } from '../../../lib/publicDecks';
import { type MissionsAndDrawSource } from './PracticeDeckPicker';
import { chulaPileDeck } from '../../../lib/dilemmaBot/chulaPile';
import type { GameAction } from './game/state';
import type { ActionDispatch, Dispatch, SetStateAction } from 'react';
import type { ReadonlyURLSearchParams } from 'next/navigation';
import type { FixtureExtras, PracticeFixture } from './practiceFixtures';
import { dropSavedGame } from './usePracticeSave';
import type { TableConfirm } from './TableConfirm';

// The deck the practice table plays (#2223): the deal of a deck, the fixture deals, the Reset deal, and the
// loads of a deck from Drive, from the offline decks or against the bot, with Load deck and Edit current deck.
// It holds page state and calls the game model; the save of the game is `usePracticeSave`.
export interface DeckLoadArgs {
  searchParams: ReadonlyURLSearchParams;
  practiceFixture: PracticeFixture | null;
  gameKey: string;
  loading: boolean;
  data: any[];
  completeData: () => Promise<any[]>;
  table: TableState;
  dispatch: (action: GameAction) => void;
  dispatchGame: ActionDispatch<[action: GameAction]>;
  setDeckEmpty: Dispatch<SetStateAction<boolean | null>>;
  setGameMenuOpen: Dispatch<SetStateAction<boolean>>;
  setOpenHand: Dispatch<SetStateAction<'hand' | 'dilemmaHand' | null>>;
  // The table's in-page confirm (#1473), never `window.confirm`, which ends fullscreen on iPadOS.
  confirm: TableConfirm;
}

export type DeckLoad = ReturnType<typeof useDeckLoad>;

const LOAD_CONFIRM = 'Load this deck? This will throw away the current game.';

export function useDeckLoad({
  searchParams,
  practiceFixture,
  gameKey,
  loading,
  data,
  completeData,
  table,
  dispatch,
  dispatchGame,
  setDeckEmpty,
  setGameMenuOpen,
  setOpenHand,
  confirm,
}: DeckLoadArgs) {
  const isFixture = practiceFixture !== null;

  // A deck loaded from Drive (#780). Once set, Reset deals it again instead of the builder's
  // currentDeck. It is kept in page state only: localStorage.currentDeck is the deck builder's
  // working copy and may hold unsaved edits.
  const [loadedDeck, setLoadedDeck] = useState<DeckList | null>(null);
  // Whether the game dealt now is a bot game (#1289), and the bot's pile when it is not Chula
  // (#1520), so Reset of `loadedDeck` deals the same bot game again. A bot game's `loadedDeck` already
  // holds the bot's pile. Every deal sets both.
  const [botGame, setBotGame] = useState(false);
  const [botPile, setBotPile] = useState<BotPileInfo | undefined>(undefined);
  // In a bot game, the deck with its own dilemmas in place of the bot's pile (#2120), so Make
  // available offline keeps a plain game too. Null in a plain game, and in a bot game whose own
  // dilemmas the page does not know (a fixture, a save from before #2120). `dealDeck` clears it for
  // a plain game; the bot deals set it after `dealDeck`, and Reset keeps it.
  const [plainDeck, setPlainDeck] = useState<DeckList | null>(null);
  // The deck as it was dealt (#779), for the game menu's read-only Decklist panel. Every deal
  // goes through `dealDeck`, so this holds the fixture deck, the builder's deck, or a deck loaded
  // from Drive, whichever the table plays now.
  const [dealtDeck, setDealtDeck] = useState<DeckList>({});
  // The Drive file of `loadedDeck`, kept in the save (#976).
  const [driveFileId, setDriveFileId] = useState<string | undefined>(undefined);
  // The Drive file of the dilemmas, when a two-step load takes them from another deck (#1114).
  // Then `driveFileId` is the file of the missions and draw deck.
  const [dilemmaDriveFileId, setDilemmaDriveFileId] = useState<string | undefined>(undefined);
  // The Drive file name of `loadedDeck`, the name of the deck when it is made offline (#1052).
  // A Drive game restored from the save has no name, so it falls back to "Drive deck".
  const [driveFileName, setDriveFileName] = useState<string | undefined>(undefined);
  // The cards the last Load deck dropped because the card data has none of that name (#1616), for
  // the warning over the table. Page state: a reload forgets it.
  const [missingCards, setMissingCards] = useState(0);
  // Set by the first deal or restore (#976). Until then `table` is the empty
  // `initialTableState`, which must not overwrite a valid save.
  const saveReadyRef = useRef(false);

  const drive = usePracticeDrive();
  const botPiles = useBotPiles(drive.beginnerDecks, drive.championshipEvents);
  const offlineDecks = useOfflineDecks(data);
  const online = useOnline();
  // Set by each deal or restore (#1053): whether the browser was offline then. Only a deck dealt
  // or restored offline can be gated, so a game in progress stays on the table when the connection
  // drops, since its images are already loaded.
  const [dealtOffline, setDealtOfflineState] = useState(false);
  // Whether the player chose Play with text cards for this deal (#2299). Per deal: every deal and
  // restore clears it with `dealtOffline`.
  const [textCards, setTextCards] = useState(false);
  const setDealtOffline = (offline: boolean) => {
    setDealtOfflineState(offline);
    setTextCards(false);
  };

  // Deals a new game from a deck. The fixture, currentDeck, and Drive loads all go through here.
  // The `?fixture=piles` deal (#802) keeps the deck order, so it places the same cards every time.
  // The fixture deck holds 27 personnel, fewer than the 20 + 12 + 2 that deal places (away team,
  // crew, brig), so it deals a second copy of the deck's personnel too, each copy its own instance.
  // The piles deal keeps the dilemmas in deck order too (#1024), so the same dilemmas go under the
  // mission every time.
  // The `?fixture=attempt` deal (#1169) then starts the attempt the popup's Start would, with its
  // default numbers, and moves the top dilemmas of the pile into the dilemma stack (#1170), as one
  // player action and so one log entry, of cards the player did not see. `tableReducer` is pure and `resetWithPiles` ignores the state it gets, so a
  // second run of the deal gives the table the page gets, and with it the ship's instance id.
  // A bot game (#1289) gets a deck that already holds the bot's pile, `opponent: 'bot'`, and the
  // pile's `botPile` unless it is the Chula pile (#1520).
  const dealDeck = (
    deck: DeckList,
    fixturePiles = false,
    fixtureAttemptPhase: AttemptPhase | null = null,
    opponent?: 'bot',
    botRevealTitle: string | null = null,
    dealtBotPile?: BotPileInfo,
  ) => {
    // The cards a piles fixture adds (`practiceFixtures.ts`), dealt to their places and not to the piles deal.
    const extras: FixtureExtras | null = fixturePiles ? (practiceFixture?.extras(data) ?? null) : null;
    const extraKeys = new Set(
      extras
        ? [
            ...extras.hand,
            ...extras.crew,
            ...extras.core,
            ...extras.lateHand,
            ...(extras.drawTop ?? []),
            ...(extras.discard ?? []),
            ...(extras.ships ?? []).flatMap((s) => [s.row, ...(s.placedOn ?? []), ...(s.crew ?? [])]),
            ...(extras.placedOnShip ?? []),
            ...(extras.placedOnMission ?? []).flatMap((p) => p.rows),
            ...(extras.placedOnCore ?? []),
          ].map((c: any) => c.collectorsinfo)
        : [],
    );
    // The cards placed on the ship (#2019), or on an extra ship (#2188), are in the deck, so a reload restores them,
    // but in no pile.
    const placedOnShipKeys = new Set(
      [...(extras?.placedOnShip ?? []), ...(extras?.ships ?? []).flatMap((s) => s.placedOn ?? [])].map((c: any) => c.collectorsinfo),
    );
    const cards = extractDrawDeck(deck).filter((c: any) => !extraKeys.has(c.collectorsinfo));
    // The extra cards' instances, made after the deal's own, so the ids of every other card are those of
    // the piles deal, and in this order, so the hand's late cards (#1727) take ids after the core's.
    const extraInstances = () => {
      if (!extras || !fixturePiles) return {};
      const hand = createCardInstances(extras.hand);
      const crew = createCardInstances(extras.crew);
      const core = createCardInstances(extras.core);
      return {
        extraHand: [...hand, ...createCardInstances(extras.lateHand)],
        extraCrew: crew,
        ...(core.length ? { extraCore: core } : {}),
        ...(extras.drawTop?.length ? { extraDrawTop: createCardInstances(extras.drawTop) } : {}),
        // Last of all (#1764), so every other card keeps the id of the costs deal.
        ...(extras.discard?.length ? { extraDiscard: createCardInstances(extras.discard) } : {}),
        ...(extras.ships?.length
          ? {
              // A ship's placed cards (#2188) take the ids after its own, face up like those of the crewed ship.
              // Its crew (#2650) take the ids after those, face up.
              extraShips: extras.ships.map(({ slot, row, placedOn, crew }) => {
                const ship = createCardInstances([row])[0];
                const placed = placedOn?.length ? { ...ship, placedOn: createCardInstances(placedOn, 'up') } : ship;
                return { slot, ship: crew?.length ? { ...placed, crew: createCardInstances(crew, 'up') } : placed };
              }),
            }
          : {}),
        // After the ships (#2019), so every other card keeps its id.
        ...(extras.placedOnShip?.length ? { extraPlacedOnShip: createCardInstances(extras.placedOnShip) } : {}),
        // Last (#2488), face up like the cards placed on a ship.
        ...(extras.placedOnMission?.length
          ? { extraPlacedOnMission: extras.placedOnMission.map(({ slot, rows }) => ({ slot, cards: createCardInstances(rows, 'up') })) }
          : {}),
        // Last (#2518), on the last core card, face up.
        ...(core.length && extras.placedOnCore?.length
          ? { extraCore: [...core.slice(0, -1), { ...core[core.length - 1], placedOn: createCardInstances(extras.placedOnCore, 'up') }] }
          : {}),
        ...(extras.noHand ? { noHand: true } : {}),
        ...(extras.noCore ? { noCore: true } : {}),
      };
    };
    const deal: TableAction = {
      type: fixturePiles ? 'resetWithPiles' : 'reset',
      cards: createCardInstances(
        fixturePiles
          ? [...cards, ...cards.filter((c: any) => c.type === 'personnel')]
          : practiceFixture?.turnStart
            ? cards
            : shuffleArray(cards),
      ),
      // A deck saved before #765 has no `backimagefile` on its missions, so it comes from `data`.
      missions: createCardInstances(withBackImageFiles(extractMissions(deck), data), 'up'),
      dilemmas: createCardInstances(
        fixturePiles
          ? extractDilemmas(deck).filter((c: any) => !placedOnShipKeys.has(c.collectorsinfo))
          : practiceFixture?.turnStart
            ? extractDilemmas(deck)
            : shuffleArray(extractDilemmas(deck)),
      ),
      ...(opponent ? { opponent } : {}),
      ...(opponent && dealtBotPile ? { botPile: dealtBotPile } : {}),
      // Last, so the ids of every other card are those of the piles deal.
      ...extraInstances(),
    };
    dispatch(deal);
    const botDealt = botRevealTitle ? tableReducer(initialTableState, deal) : null;
    const botLabel =
      botDealt && botRevealTitle
        ? fixtureBotLabelAttempt(
            botDealt,
            botRevealTitle,
            practiceFixture?.botReveal?.spend,
            practiceFixture?.botReveal?.awayTeamSlot,
            practiceFixture?.botReveal ?? undefined,
          )
        : null;
    if (botDealt && botLabel) {
      const phase: TableAction = { type: 'setAttemptPhase', phase: 'face' };
      if (botLabel.stops.length) dispatch({ type: 'batch', actions: botLabel.stops, unseen: true });
      dispatch(botLabel.start);
      dispatch(phase);
      dispatch({ type: 'batch', actions: botLabel.stack, unseen: true });
      // The flip rolls a dilemma's selection before the player's choice from the table it reveals in
      // (#1594), and `table` is still this render's, so it gets the table these actions leave.
      const beforeFlip = [...botLabel.stops, botLabel.start, phase, ...botLabel.stack].reduce(tableReducer, botDealt);
      dispatchGame(withShuffleOrders(beforeFlip, { type: 'flip', id: botLabel.revealId }));
    }
    if (fixtureAttemptPhase) {
      let dealt = tableReducer(initialTableState, deal);
      // `?fixture=about-to-fail` (#2196): Five of Twelve, dealt at the end of the crew, joins the away team at Archer IV,
      // and that away team attempts it.
      const joins: TableAction[] = practiceFixture?.aboutToFail
        ? (dealt.missions[FIXTURE_SHIP_SLOT]?.ships[0]?.crew ?? [])
            .filter((c) => PRACTICE_ABOUT_TO_FAIL_CREW.includes(c.card?.originalName))
            .map((c) => ({ type: 'move', id: c.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'awayTeam' } }))
        : [];
      if (joins.length) {
        dispatch({ type: 'batch', actions: joins, unseen: true });
        dealt = joins.reduce(tableReducer, dealt);
      }
      const start = fixtureAttempt(dealt, practiceFixture?.aboutToFail ? 0 : undefined);
      if (start) {
        dispatch(start);
        // Dilemmas and events on the attempted mission, for its column of placed cards (#1180).
        if (!practiceFixture?.aboutToFail) dispatch({ type: 'batch', actions: fixtureAttemptPlacedOn(dealt), unseen: true });
        // The attempt starts in the choice phase, where the stack is face up, so the facing fixture
        // switches phase first and its stack lands face down (#1189).
        if (fixtureAttemptPhase === 'face') {
          dispatch({ type: 'setAttemptPhase', phase: 'face' });
          dispatch({ type: 'batch', actions: fixtureAttemptStack(dealt), unseen: true });
        }
      }
    }
    // `?fixture=bot-orders` (#2026): the first Chula title with three copies in the pile, one copy beneath Moab IV and
    // one on top of the pile, Moab IV completed and a score of 5.
    if (fixturePiles && practiceFixture?.botOrders) {
      const dealt = tableReducer(initialTableState, deal);
      const titleOf = (c: CardInstance) => cardTitleOf(cardDisplayName(c.card));
      const copies = dealt.dilemmaPile.find((c) => dealt.dilemmaPile.filter((d) => titleOf(d) === titleOf(c)).length >= 3);
      const [under, top] = copies ? dealt.dilemmaPile.filter((d) => titleOf(d) === titleOf(copies)) : [];
      if (under && top)
        dispatch({
          type: 'batch',
          unseen: true,
          actions: [
            { type: 'move', id: under.id, to: { zone: 'missionPile', missionIndex: 0, pile: 'underMission' } },
            { type: 'move', id: top.id, to: 'dilemmaPile', position: 'top' },
            { type: 'setMissionCompleted', missionIndex: 0, completed: true },
            { type: 'adjustScore', delta: 5 },
          ],
        });
    }
    // `?fixture=resolving` (#1728): These Are The Voyages moves from the hand into the resolving zone, a
    // play charged and logged as any play is. `table` is still this render's, so it reads the dealt table.
    if (fixturePiles && practiceFixture?.resolving) {
      const dealt = tableReducer(initialTableState, deal);
      const event = dealt.hand.find((c) => c.card?.originalName === RESOLVING_FIXTURE_EVENT);
      if (event) dispatchGame(withShuffleOrders(dealt, { type: 'move', id: event.id, to: 'resolving' }, []));
    }
    setDeckEmpty(isDeckEmpty(deck));
    setDealtDeck(deck);
    setBotGame(opponent === 'bot');
    setBotPile(opponent === 'bot' ? dealtBotPile : undefined);
    if (opponent !== 'bot') setPlainDeck(null);
    setDealtOffline(!isBrowserOnline());
    setOpenHand(null);
    saveReadyRef.current = true;
  };

  const initDeck = () => {
    if (loadedDeck) {
      dealDeck(loadedDeck, false, null, botGame ? 'bot' : undefined, null, botPile);
      return;
    }

    if (isFixture) {
      if (loading || data.length === 0) return;
      dealDeck(
        practiceFixture.deck(data),
        practiceFixture.piles,
        practiceFixture.attemptPhase,
        practiceFixture.bot ? 'bot' : undefined,
        practiceFixture?.botReveal?.title ?? null,
      );
      return;
    }

    try {
      const raw = localStorage.getItem('currentDeck');
      // No deck to deal (#949): the table records it, so the splash offers Load deck alone.
      if (!raw) {
        setDeckEmpty(true);
        return;
      }
      const deck: DeckList = JSON.parse(raw);
      dealDeck(deck);
    } catch {
      // a deck that does not parse is no deck
      setDeckEmpty(true);
    }
  };

  // A Google sign-in that started from Load deck comes back with `?openPicker=true` (#980). The
  // table opens the picker, and drops the parameter so a reload does not open it again.
  useEffect(() => {
    if (searchParams.get('openPicker') !== 'true') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('openPicker');
    window.history.replaceState({}, '', url.pathname + url.search);
    drive.openPicker();
  }, []);

  // The game menu's Load deck item (#780): closes the menu and opens the Drive picker.
  const handleLoadDeckClick = () => {
    setGameMenuOpen(false);
    drive.openPicker();
  };

  // The game menu's Edit current deck (#1407): closes the menu, confirms, drops the saved game so the
  // next visit of the table deals the edited deck, and opens the dealt deck in the deck builder, in
  // the same tab. A Drive deck with no session signs in first and comes back to the builder.
  const handleEditDeckClick = async () => {
    setGameMenuOpen(false);
    if (!(await confirm('Edit this deck? This will throw away the current game.', 'Edit deck'))) return;
    const isBotGame = table.opponent === 'bot';
    const destination = editDeckDestination({
      isFixture,
      loaded: loadedDeck !== null,
      driveFileId,
      dilemmaDriveFileId,
      driveFileName,
      botGame: isBotGame,
      dealtDeck,
      deckName: dealtDeckName(),
      offlineRecord: dealtOfflineRecord,
    });
    saveReadyRef.current = false;
    try {
      dropSavedGame(gameKey);
    } catch {
      // the next visit restores the old game
    }
    openEditDestination(destination);
  };

  // Hands a copy or an offline record over to the builder in sessionStorage, and opens the builder.
  const openEditDestination = (destination: EditDeckDestination) => {
    try {
      if (destination.kind !== 'link') {
        const { name, contents } = destination;
        const handoff: EditDeckHandoff =
          destination.kind === 'offline'
            ? { name, contents, driveFileId: destination.driveFileId, offlineFingerprint: destination.offlineFingerprint }
            : { name, contents };
        sessionStorage.setItem(EDIT_DECK_HANDOFF_KEY, JSON.stringify(handoff));
      }
    } catch {
      // the builder opens without the copy
    }
    if (destination.kind === 'link' && destination.needsDrive) drive.openWithDrive(destination.href);
    else navigateTo(destination.href);
  };

  // The plain offline record of the deal (#2276): a bot game edits the record of its plain deck. Edit
  // current deck opens it, offline too (#2277).
  const recordDeck = table.opponent === 'bot' ? plainDeck : dealtDeck;
  const recordKey = recordDeck && offlineDecks.decks.length > 0 ? fingerprint(recordDeck) : null;
  const dealtOfflineRecord = offlineDecks.decks.find((d) => d.fingerprint === recordKey && !d.botOnly);
  // Edit current deck needs the network unless it opens an offline record.
  const editDeckWorksOffline = !isFixture && loadedDeck !== null && dealtOfflineRecord !== undefined;

  // The Edit action of a row of the Offline view (#2276): opens the record in the builder. The
  // saved game stays, since the record may not be the deck dealt now.
  const editOfflineDeck = (record: OfflineDeck) => {
    setGameMenuOpen(false);
    openEditDestination(offlineEditDestination(record));
  };

  // The Drive file that stands for the dealt deck, for Make available offline (#2276): the file of a
  // Drive load with no separate dilemma file, or the builder's `deckFile.id` for the builder's deck.
  // A public deck has no Drive file.
  const dealtDriveFileId = (): string | undefined => {
    if (isFixture) return undefined;
    let id: unknown;
    if (loadedDeck) {
      id = dilemmaDriveFileId ? undefined : driveFileId;
    } else {
      try {
        const raw = localStorage.getItem('deckFile');
        id = raw ? JSON.parse(raw)?.id : undefined;
      } catch {
        id = undefined;
      }
    }
    return typeof id === 'string' && id && !isPublicDeckId(id) ? id : undefined;
  };

  // The base deck of the picker's step 2 (#1114, #1290): the missions and draw deck of a Drive deck,
  // or of the deck dealt now. Confirms first, since a load throws away the current game, and gives
  // null when the player declines or the fetch fails.
  const confirmAndFetchBaseDeck = async (
    source: MissionsAndDrawSource,
  ): Promise<{ deck: DeckList; fileId: string | undefined; name: string; missing: number; missingOfMissionsAndDraw: number } | null> => {
    if (!(await confirm(LOAD_CONFIRM, 'Load deck'))) return null;
    if (source.kind === 'current') {
      return {
        deck: dealtDeck,
        fileId: loadedDeck ? driveFileId : undefined,
        name: dealtDeckName(),
        missing: 0,
        missingOfMissionsAndDraw: 0,
      };
    }
    const tsv = await drive.fetchDeckTsv(source.file);
    if (tsv === null) return null;
    const cards = await completeData();
    const parsed = missingCardsOf(tsv, cards);
    return {
      deck: deckFromTsv(tsv, cards),
      fileId: source.file.id,
      name: source.file.name,
      missing: parsed.missing,
      missingOfMissionsAndDraw: missingInPiles(parsed, ['mission', 'drawDeck']),
    };
  };

  // The picker's step 2 (#1114): the missions and draw deck of step 1 with the dilemmas of a Drive
  // deck, the step-1 deck's own too, which deals that whole deck (#1290). Confirms once, then deals
  // the combined deck, which Reset deals again and the save keeps as a Drive game.
  const loadDriveDilemmas = async (source: MissionsAndDrawSource, dilemmaFile: { id: string; name: string }) => {
    const base = await confirmAndFetchBaseDeck(source);
    if (base === null) return;
    const sameDeck = source.kind === 'drive' && source.file.id === dilemmaFile.id;
    let deck = base.deck;
    let missing = base.missing;
    if (!sameDeck) {
      const dilemmaTsv = await drive.fetchDeckTsv(dilemmaFile);
      if (dilemmaTsv === null) return;
      const cards = await completeData();
      deck = mergeDeckPiles(base.deck, deckFromTsv(dilemmaTsv, cards), ['dilemmaPile']);
      missing = base.missingOfMissionsAndDraw + missingInPiles(missingCardsOf(dilemmaTsv, cards), ['dilemmaPile']);
    }
    setLoadedDeck(deck);
    setDriveFileId(base.fileId);
    setDilemmaDriveFileId(sameDeck ? undefined : dilemmaFile.id);
    setDriveFileName(sameDeck ? base.name : `${base.name} + ${dilemmaFile.name} dilemmas`);
    dealDeck(deck);
    setMissingCards(missing);
    drive.closePicker();
  };

  // Step 2's Play against the bot (#1290): the missions and draw deck of step 1 with the bot's pile
  // the player chose (#1520) as the dilemma pile, and the bot-game flag of #1289. The Chula pile, or
  // the dilemmas of a beginner or Championship deck less the titles the bot ignores, with the
  // affiliations of that deck's personnel. The name stays the base deck's, since the game menu adds
  // "vs the bot" and the pile itself.
  const playDriveBot = async (source: MissionsAndDrawSource, choice: BotPileChoice) => {
    const base = await confirmAndFetchBaseDeck(source);
    if (base === null) return;
    let pile = chulaPileDeck(data);
    let pileInfo: BotPileInfo | undefined;
    let missing = base.missingOfMissionsAndDraw;
    if (choice.id !== CHULA_BOT_PILE_ID) {
      const text = botPiles.textOf(choice.id) ?? (await drive.fetchDeckTsv({ id: choice.id }));
      if (text === null) return;
      missing += missingInPiles(missingCardsOf(text, data), ['dilemmaPile']);
      const chosen = botPileDeckOf(text, deckFromTsv(text, data), data);
      pile = chosen.pile;
      pileInfo = {
        id: choice.id,
        name: choice.name,
        affiliations: chosen.affiliations,
        ...(chosen.triggers.length ? { triggers: chosen.triggers } : {}),
        missions: chosen.missions,
        songCards: chosen.songCards,
      };
    }
    const deck = mergeDeckPiles(base.deck, pile, ['dilemmaPile']);
    // The deck's own dilemmas (#2120): those of the base deck, unless the base is the deck dealt now
    // in a bot game, whose dilemma pile is the last bot pile; then the own dilemmas carry over.
    const plain = source.kind === 'current' && botGame ? plainDeck : base.deck;
    setLoadedDeck(deck);
    setDriveFileId(base.fileId);
    setDilemmaDriveFileId(undefined);
    setDriveFileName(base.name);
    dealDeck(deck, false, null, 'bot', null, pileInfo);
    setPlainDeck(plain);
    setMissingCards(missing);
    drive.closePicker();
  };

  // "Keep the current missions and draw deck" needs a dealt deck with a mission or a draw card.
  const canKeepCurrentMissionsAndDraw = Object.values(dealtDeck).some(
    (entry) => (entry?.count ?? 0) > 0 && entry?.row && cardPileFor(entry.row) !== 'dilemmaPile',
  );

  // An offline deck chosen from the not-available message or from Load deck while offline (#1053).
  // It deals the same way a Drive load does, so Reset deals it again, and the save keeps it as a
  // Drive game with no file, which restores it with no Drive call. With a downloaded bot pile it
  // deals a bot game with that pile, as `playDriveBot` does (#2120), and keeps the record's own
  // dilemmas for a later Make available offline.
  const playOfflineDeck = async (record: OfflineDeck, confirmFirst: boolean, pile?: OfflineBotPile) => {
    if (confirmFirst && !(await confirm(LOAD_CONFIRM, 'Load deck'))) return;
    const deck = pile ? botGameDeck(record, pile) : record.deck;
    dealAsDriveGame(deck, record.name);
    if (pile) {
      dealDeck(deck, false, null, 'bot', null, pile.botPile);
      setPlainDeck(record.botOnly ? null : record.deck);
    } else {
      dealDeck(deck);
    }
    setMissingCards(0);
    drive.closePicker();
  };

  // The start of a Drive-game deal with no file, shared by an offline record and its pending edit.
  const dealAsDriveGame = (deck: DeckList, name: string) => {
    setLoadedDeck(deck);
    setDriveFileId(undefined);
    setDilemmaDriveFileId(undefined);
    setDriveFileName(name);
  };

  // A record's pending edit played with text cards (#2299): dealt the way `playOfflineDeck` deals a
  // record, from `pendingEdit.deck` and its name. The record and its pending edit stay as they are,
  // and `useOfflineDecks` still completes the edit online.
  const playPendingEdit = async (record: OfflineDeck, confirmFirst: boolean) => {
    const edit = record.pendingEdit;
    if (!edit) return;
    if (confirmFirst && !(await confirm(LOAD_CONFIRM, 'Load deck'))) return;
    dealAsDriveGame(edit.deck, edit.name);
    dealDeck(edit.deck);
    setTextCards(true);
    setMissingCards(0);
    drive.closePicker();
  };

  // Offline, a deck that is not in the offline record would show a table of cards with no images, so
  // the page shows the offline decks instead (#1053). A fixture route is a test path and is exempt.
  // With the card data in hand (the offline deck cache keeps a copy after one online visit, #2253) the
  // panel also offers Play with text cards for the dealt deck (#2299), which opens the table for this
  // deal, and the cards with no cached image show as text. With no card data the page cannot deal the
  // cards, so the block stays and only the offline decks are offered. Nothing downloads an image
  // the player did not ask for: a builder deck is stored only by Make available offline.
  const deckNotOfflineRecord = !online && dealtOffline && !isFixture && !isDeckEmpty(dealtDeck) && !offlineDecks.isOffline(dealtDeck);
  const textCardsOffered = deckNotOfflineRecord && data.length > 0;
  const deckNotOffline = deckNotOfflineRecord && !(textCardsOffered && textCards);
  const playWithTextCards = () => setTextCards(true);

  // The record of the builder's deck from before its last edit (#2285), when the builder's deck is
  // not available offline: the panel offers it first, as the offline version of the same deck.
  const olderOfflineRecord = (): OfflineDeck | undefined => {
    if (!deckNotOffline || loadedDeck) return undefined;
    const read = (key: string): unknown => {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : undefined;
      } catch {
        return undefined;
      }
    };
    const file = read('deckFile') as { id?: unknown; name?: unknown } | undefined;
    // The name Make available offline gave the record: `deckFile.name`, as `dealtDeckName` reads it.
    // The builder's title can differ from it until a Save, so it is only the fallback.
    const title = read('deckTitle');
    const name = typeof file?.name === 'string' && file.name.trim() ? file.name : typeof title === 'string' ? title : undefined;
    return sameDeckRecord(offlineDecks.decks, {
      driveFileId: typeof file?.id === 'string' ? file.id : undefined,
      title: name,
    });
  };

  // The name of the dealt deck, for Make available offline (#1052): the Drive file name for a Drive
  // load, and the deck builder's `deckFile.name` (written by `useDriveSync`) for the builder deck.
  const dealtDeckName = (): string => {
    if (loadedDeck) return driveFileName ?? 'Drive deck';
    if (isFixture) return 'Practice fixture deck';
    try {
      const raw = localStorage.getItem('deckFile');
      const name = raw ? JSON.parse(raw)?.name : undefined;
      return typeof name === 'string' && name.trim() ? name : 'My deck';
    } catch {
      return 'My deck';
    }
  };

  return {
    botGame,
    botPile,
    plainDeck,
    dealtDeck,
    missingCards,
    setMissingCards,
    drive,
    botPiles,
    offlineDecks,
    online,
    initDeck,
    handleLoadDeckClick,
    handleEditDeckClick,
    editDeckWorksOffline,
    editOfflineDeck,
    dealtDriveFileId,
    loadDriveDilemmas,
    playDriveBot,
    canKeepCurrentMissionsAndDraw,
    playOfflineDeck,
    playPendingEdit,
    deckNotOffline,
    textCardsOffered,
    playWithTextCards,
    olderOfflineRecord,
    dealtDeckName,
    loadedDeck,
    setLoadedDeck,
    setBotGame,
    setBotPile,
    setPlainDeck,
    setDealtDeck,
    driveFileId,
    setDriveFileId,
    dilemmaDriveFileId,
    setDilemmaDriveFileId,
    driveFileName,
    setDriveFileName,
    saveReadyRef,
    setDealtOffline,
  };
}
