'use client';

import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import posthog from 'posthog-js';
import { useSearchParams } from 'next/navigation';
import useFilterData from '../hooks/useFilterData';
import useLocalStorage from '../hooks/useLocalStorage';
import useSearchViewMode from '../hooks/useSearchViewMode';
import { useMediaQuery } from '../hooks/useMediaQuery';
import DeckUploader from './DeckUploader';
import DeckListPile from './DeckListPile';
import { DrivePickerModal } from './DrivePickerModal';
import { SaveAsDialog } from './SaveAsDialog';
import { DriveConflictDialog } from './DriveConflictDialog';
import PileAggregate from './PileAggregate';
import IconPill from './IconPill';
import CollapsibleSection from './CollapsibleSection';
import KeywordBadge from './KeywordBadge';
import SpeciesBadge from './SpeciesBadge';
import AffiliationBadge from './AffiliationBadge';
import MissionBranchSelector from './MissionBranchSelector';
import Button from './Button';
import Dialog from './Dialog';
import PileAggregateCostChart from './PileAggregateCostChart';
import PileAggregateAttributeChart from './PileAggregateAttributeChart';
import PileAggregateDilemmaTypeChart from './PileAggregateDilemmaTypeChart';
import BarChart from './BarChart';
import SkillsChart from './SkillsChart';
import type { HqOption } from './SkillsChart';
import SearchOverlay from './SearchOverlay';
import SearchBar from './SearchBar';
import SearchPills from './SearchPills';
import SearchResults from './SearchResults';
import { CardDef } from '../types';
import { signIn } from 'next-auth/react';
import { missionRequirements } from '../lib/missionRequirements';
import { parsedRequirementsOf } from '../lib/requirementRules';
import { getReportsToOptions } from '../lib/reportsToOptions';
import { unionAlignValues, unionSortedLabels } from '../lib/chartAggregation';
import type { ParsedMissionRequirements } from '../lib/missionRequirements';
import Link from 'next/link';
import {
  FaSave,
  FaSearch,
  FaTrash,
  FaFileAlt,
  FaFileExport,
  FaFileUpload,
  FaFileImport,
  FaSignInAlt,
  FaFolderOpen,
  FaList,
  FaChevronLeft,
  FaChevronDown,
  FaChartBar,
  FaPlayCircle,
  FaPlus,
  FaTh,
  FaPencilAlt,
  FaShareAlt,
  FaSpinner,
  FaTimes,
  FaBalanceScale,
  FaChartLine,
  FaCog,
} from 'react-icons/fa';
import { isEarlyAccessUser } from '../lib/featureFlags';
import { Tooltip } from 'react-tooltip';
import type { CardData } from '../lib/loadCards';
import type { DeckPile } from '../app/decks/deckBuilderUtils';
import {
  brokenMissionRulesMessage,
  lackeyText,
  missingCardsMessage,
  titleLimitMessage,
  titlesOverLimitMessage,
} from '../app/decks/deckBuilderUtils';
import PlaytestSignInHint from './PlaytestSignInHint';
import {
  type ShareFailure,
  ShareRequestError,
  isOffline,
  shareCreateMessage,
  shareFailureFromError,
  shareFailureFromResponse,
  shareLoadMessage,
} from '../lib/shareErrors';
import { getCardCounts, formatCardCountLabel } from '../lib/cardCount';
import useDriveSync from '../hooks/useDriveSync';
import useDeckState from '../hooks/useDeckState';
import { usePlaytestCards, useWithPlaytestCards } from '../hooks/usePlaytestCards';
import { cardDataNotice, NO_CARDS, NO_COLUMNS, useCardData } from '../hooks/useCardData';
import { useRegisterServiceWorker } from '../hooks/useRegisterServiceWorker';
import { useOnline } from '../app/decks/practice/useOnline';
import { cardImageUrl, showCardMissing } from '../lib/cardImageUrl';

interface DeckBuilderClientProps {
  // The page passes none, and the client fetches the card data (#2253); a test may hand it over.
  data?: CardData[];
  columns?: string[];
}

export default function DeckBuilderClient({ data: givenData, columns: givenColumns }: DeckBuilderClientProps) {
  // The worker that serves this page offline (#2254).
  useRegisterServiceWorker();
  const cardData = useCardData(givenData && { data: givenData, columns: givenColumns ?? NO_COLUMNS });
  const publicData = cardData.status === 'loaded' ? cardData.data : NO_CARDS;
  const columns = cardData.status === 'loaded' ? cardData.columns : NO_COLUMNS;
  const cardDataMessage = cardDataNotice(cardData);
  // A playtester's playtest cards join after the public cards (#1614).
  const data = useWithPlaytestCards(publicData);
  const playtestSettled = usePlaytestCards().settled;
  // Every load of a deck by name waits for the public card data and the playtest cards (#1615,
  // #2253): a load against a partial list would drop the cards it does not find.
  const dataComplete = cardData.status === 'loaded' && playtestSettled;
  const searchParams = useSearchParams();
  const isFixture = searchParams.get('fixture') === '1';

  const [searchQuery, setSearchQuery] = useState('');

  const [analysisCollapsed, setAnalysisCollapsed] = useLocalStorage<Record<string, boolean>>('analysisCollapsed', {
    'Personnel skills': true,
    Keywords: true,
    Species: true,
    Affiliation: true,
    Icons: true,
    Costs: true,
    Attributes: true,
  });
  const [shareState, setShareState] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle');
  const [pendingShareContent, setPendingShareContent] = useState<string | null>(null);
  const [pendingShareTitle, setPendingShareTitle] = useState<string | null>(null);
  const [pendingShareWarning, setPendingShareWarning] = useState<boolean>(false);
  const [shareLoadError, setShareLoadError] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  // A failed share (#1441): its message stays until the user retries or closes it.
  const [shareFailure, setShareFailure] = useState<ShareFailure | null>(null);
  const [copyTextState, setCopyTextState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  // Drops the shared deck and keeps the deck in the browser.
  const dismissPendingShare = () => {
    setPendingShareWarning(false);
    setPendingShareContent(null);
    setPendingShareTitle(null);
  };

  const {
    currentDeck,
    setCurrentDeck,
    deckTitle,
    setDeckTitle,
    missionBranchSelections,
    setMissionBranchSelections,
    isDirty,
    clearDirty,
    incrementIncluded,
    decrementIncluded,
    clearDeck,
    handleFileLoad,
    loadDeckInRender,
    missingCards,
    dismissMissingCards,
    titleLimitNotice,
    dismissTitleLimitNotice,
    overLimitTitles,
    brokenRules,
  } = useDeckState({
    data,
    dataComplete,
    isFixture,
    // A full load drops the trekcc.org link of a Championship deck (#1310). The callback runs only
    // on a load, after useDriveSync below has given clearDeckSource its value.
    onFullLoad: () => clearDeckSource(),
  });

  // The flag of a deck over the title limit (#1972). A dismiss hides this message only: when the
  // titles over the limit change, the flag shows again.
  const overLimitMessage = overLimitTitles.length > 0 ? titlesOverLimitMessage(overLimitTitles) : '';
  const [dismissedOverLimit, setDismissedOverLimit] = useState('');
  const showOverLimit = overLimitMessage !== '' && overLimitMessage !== dismissedOverLimit;

  // The warning of a mission pile that breaks a mission's own rule, "You cannot command another headquarters
  // mission" (#3098), dismissed the same way.
  const brokenRulesMessage = brokenRules.length > 0 ? brokenMissionRulesMessage(brokenRules) : '';
  const [dismissedBrokenRules, setDismissedBrokenRules] = useState('');
  const showBrokenRules = brokenRulesMessage !== '' && brokenRulesMessage !== dismissedBrokenRules;

  const currentDeckRows = useMemo(() => {
    return Object.keys(currentDeck)
      .map((collectorsinfo) => currentDeck[collectorsinfo].row)
      .filter((row) => row.count > 0);
  }, [currentDeck]);

  useEffect(() => {
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const shareId = params.get('share');
      if (shareId) {
        window.history.replaceState({}, '', '/decks');
        try {
          if (isOffline()) throw new ShareRequestError({ code: 'offline', status: null });
          let pasteResponse: Response;
          try {
            pasteResponse = await fetch(`/api/share?id=${shareId}`);
          } catch {
            throw new ShareRequestError({ code: 'offline', status: null });
          }
          if (!pasteResponse.ok) throw new ShareRequestError(await shareFailureFromResponse(pasteResponse));
          const { content, title } = await pasteResponse.json();
          if (typeof content !== 'string') {
            throw new ShareRequestError({ code: 'other', status: pasteResponse.status });
          }
          setPendingShareContent(content);
          setPendingShareTitle(title || null);
        } catch (error) {
          const failure = shareFailureFromError(error);
          posthog.capture('deckBuilder.share.failed', { code: failure.code, status: failure.status, context: 'load' });
          setShareLoadError(shareLoadMessage(failure));
        }
      }
    })();
  }, []);

  const createLackeyTSV = (): string => lackeyText(currentDeck);
  const online = useOnline();

  const {
    session,
    deckFile,
    resetDeckFile,
    clearDeckSource,
    driveFiles,
    showChampionshipDecks,
    championshipEvents,
    showBeginnerDecks,
    beginnerDecks,
    showDrivePicker,
    drivePickerMode,
    browsedFolder,
    setBrowsedFolder,
    loadingFromGDrive,
    compareDeckRows,
    compareDeckName,
    savingToGDrive,
    savedRecently,
    savedOffline,
    saveError,
    offlineNotice,
    showSaveAsDialog,
    pendingSaves,
    loadOfflineDeck,
    offlineDecks,
    loadPendingSave,
    driveConflict,
    overwriteDriveCopy,
    saveConflictUnderTitle,
    cancelDriveConflict,
    fetchDriveFile,
    fetchCompareDriveFile,
    clearCompareDeck,
    deleteDriveFile,
    createDriveFolder,
    moveDriveFile,
    renameDriveFile,
    writeToDrive,
    confirmSaveAs,
    cancelSaveAs,
    openDeckPicker,
    openComparePicker,
    closeDrivePicker,
    handleFilesLoad,
    bulkImportPending,
    showBulkSaveAsDialog,
    bulkImportStatus,
    bulkImportResults,
    bulkImportSkipped,
    bulkImportError,
    cancelBulkSaveAs,
    requestDriveSignInForBulkImport,
    confirmBulkSaveAs,
    closeBulkImportResults,
    pendingDriveWarning,
    pendingDriveFileName,
    confirmPendingDriveFile,
    cancelPendingDriveFile,
  } = useDriveSync({
    data,
    deckTitle,
    createLackeyTSV,
    handleFileLoad,
    loadDeckInRender,
    clearDirty,
    deckIsEmpty: Object.keys(currentDeck).length === 0,
    dataComplete,
    setDeckTitle,
  });

  // An offline Save keeps the deck in the browser until Drive can take it (#2255). An offline deck
  // with no Drive file keeps its edit on the offline record only (#2277).
  const savedOfflineNotice = (
    <span className="text-2xs text-green-400 font-medium" data-testid="saved-offline-notice">
      {!deckFile?.id && deckFile?.offlineFingerprint
        ? 'Saved in this browser. The offline deck downloads the edit when you are online.'
        : 'Saved in this browser. It goes to Google Drive when you are online.'}
    </span>
  );

  // A `?share=` deck waits for the card data, a playtester's playtest cards too (#1616). Then it loads in render when the deck is empty, and
  // asks first otherwise. The decision is made once for each shared deck and `data`.
  const [decidedShare, setDecidedShare] = useState<{ content: string; data: typeof data } | null>(null);
  if (
    pendingShareContent &&
    data.length > 0 &&
    dataComplete &&
    (decidedShare?.content !== pendingShareContent || decidedShare.data !== data)
  ) {
    setDecidedShare({ content: pendingShareContent, data });
    if (Object.keys(currentDeck).length === 0) {
      loadDeckInRender(pendingShareTitle || 'shared-deck', pendingShareContent);
      clearDeckSource();
      setPendingShareContent(null);
    } else {
      setPendingShareWarning(true);
    }
  }

  const exportLackeyDeckToDisk = () => {
    posthog.capture('deckBuilder.lackeyExport.start');

    const tsvString = createLackeyTSV();
    const blob = new Blob([tsvString], { type: 'text/tab-separated-values' });

    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = `${deckTitle || 'deck'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    URL.revokeObjectURL(url);
    posthog.capture('deckBuilder.lackeyExport.finish', { bytes: tsvString.length });
  };

  const shareDeck = async () => {
    if (currentDeckRows.length === 0) {
      setShareState('error');
      setShareFailure(null);
      setShareError('Deck is empty');
      setTimeout(() => {
        setShareState('idle');
        setShareError(null);
      }, 3000);
      return;
    }
    setShareState('copying');
    setShareError(null);
    setShareFailure(null);
    setCopyTextState('idle');
    setShareUrl(null);
    try {
      const tsv = createLackeyTSV();
      // Build the URL as a promise so we can pass it to ClipboardItem synchronously
      // (preserves the user gesture context on iOS Safari, where writeText fails after async)
      const urlPromise = (
        isOffline()
          ? Promise.reject(new ShareRequestError({ code: 'offline', status: null }))
          : fetch('/api/share', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ content: tsv, title: deckTitle }),
            }).catch(() => {
              throw new ShareRequestError({ code: 'offline', status: null });
            })
      )
        .then(async (res) => {
          if (!res.ok) throw new ShareRequestError(await shareFailureFromResponse(res));
          return res.json();
        })
        .then((json: { id: string }) => `${window.location.origin}/decks?share=${json.id}`);

      let copied = false;
      // ClipboardItem with a Promise preserves the user gesture on iOS Safari
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({
              'text/plain': urlPromise.then((url) => new Blob([url], { type: 'text/plain' })),
            }),
          ]);
          copied = true;
        } catch {
          // Clipboard write failed — fall through to writeText fallback
        }
      }

      const url = await urlPromise;
      setShareUrl(url);

      if (!copied) {
        try {
          await navigator.clipboard.writeText(url);
          copied = true;
        } catch {
          // Clipboard unavailable — URL input is shown for manual copy
        }
      }

      setShareState(copied ? 'copied' : 'idle');
      setTimeout(() => {
        setShareState('idle');
        setShareUrl(null);
      }, 15000);
    } catch (error) {
      const failure = shareFailureFromError(error);
      posthog.capture('deckBuilder.share.failed', { code: failure.code, status: failure.status, context: 'create' });
      setShareState('error');
      setShareFailure(failure);
      setShareError(shareCreateMessage(failure));
    }
  };

  const dismissShareFailure = () => {
    setShareState('idle');
    setShareFailure(null);
    setShareError(null);
    setCopyTextState('idle');
  };

  const copyDeckAsText = async () => {
    try {
      await navigator.clipboard.writeText(createLackeyTSV());
      setCopyTextState('copied');
    } catch {
      setCopyTextState('error');
    }
  };

  // The message of a failed share, with the two ways to give the deck to someone without
  // the share service (#1441). Rendered under the menu item and under each toolbar.
  const shareFailurePanel = (testId: string, onExport?: () => void) =>
    shareFailure &&
    shareError && (
      <div data-testid={testId} role="alert" className="flex flex-col gap-1 text-2xs text-red-400">
        <div className="flex items-start gap-2">
          <span className="font-medium min-w-0 grow">{shareError}</span>
          <button className="shrink-0 text-red-300 hover:text-white" onClick={dismissShareFailure} aria-label="Close the share error">
            <FaTimes />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button className="underline hover:text-white" onClick={copyDeckAsText}>
            Copy deck as text
          </button>
          <button
            className="underline hover:text-white"
            onClick={() => {
              exportLackeyDeckToDisk();
              onExport?.();
            }}
          >
            Export to LackeyCCG
          </button>
          {copyTextState === 'copied' && <span className="text-green-400">Copied the deck as text</span>}
          {copyTextState === 'error' && <span>The clipboard is not available. Use Export to LackeyCCG.</span>}
        </div>
      </div>
    );

  const practiceHref = isFixture ? '/decks/practice?fixture=1' : '/decks/practice';
  const drawDeckEmpty = !currentDeckRows.some((row) => row.pile === 'drawDeck');

  const filteredData = useFilterData(false, data, columns, searchQuery, currentDeckRows);
  const cardCountLabel = useMemo(() => formatCardCountLabel(getCardCounts(filteredData)), [filteredData]);

  const activeCompareDeckRows = compareDeckRows.length > 0 ? compareDeckRows : undefined;

  const costAttributeDecks = useMemo(() => {
    const decks = [{ id: 'current', name: '# of Occurrences', rows: currentDeckRows }];
    if (activeCompareDeckRows) {
      decks.push({ id: 'compare', name: compareDeckName ?? 'Comparison deck', rows: activeCompareDeckRows });
    }
    return decks;
  }, [currentDeckRows, activeCompareDeckRows, compareDeckName]);

  const aggregatedMissionReqs = useMemo(() => {
    const totals: Record<string, number> = {};
    const missionRows = currentDeckRows.filter((row) => row.pile === 'mission');
    // The requirements as the deck's cards change them (#1828, Crescent Nebula), as the practice table reads them.
    const parsedRows = parsedRequirementsOf(missionRows);
    missionRows.forEach((row, i) => {
      const parsed = parsedRows[i];
      const selectedIndex = missionBranchSelections[row.name] ?? null;

      // "None" (-1) means ignore this mission entirely for skill requirements
      if (selectedIndex === -1) return;

      // Always include mandatory skills (common to every branch)
      Object.entries(parsed.mandatory).forEach(([skill, n]) => {
        totals[skill] = (totals[skill] || 0) + n;
      });
      if (parsed.orBranches) {
        const branches = selectedIndex !== null ? [parsed.orBranches[selectedIndex]] : parsed.orBranches;
        // Union across all included branches (conservative when no selection)
        const branchUnion: Record<string, number> = {};
        for (const branch of branches) {
          Object.entries(branch).forEach(([skill, n]) => {
            branchUnion[skill] = Math.max(branchUnion[skill] || 0, n);
          });
        }
        Object.entries(branchUnion).forEach(([skill, n]) => {
          totals[skill] = (totals[skill] || 0) + n;
        });
      }
    });
    return totals;
  }, [currentDeckRows, missionBranchSelections]);

  const parsedMissionReqs = useMemo(() => {
    const result: Record<string, ParsedMissionRequirements> = {};
    const missionRows = currentDeckRows.filter((row) => row.pile === 'mission');
    const parsedRows = parsedRequirementsOf(missionRows);
    missionRows.forEach((row, i) => {
      result[row.name] = parsedRows[i];
    });
    return result;
  }, [currentDeckRows]);

  // The list on every screen, so the server and the hydrating render agree (#1456, #1453).
  const [viewMode, setViewMode] = useSearchViewMode();

  // activeView controls which panel is shown in the desktop left panel
  const [activeView, setActiveView] = useState<'search' | 'deck'>('deck');
  // mobileView controls which full-page view is shown on mobile
  const [mobileView, setMobileView] = useState<'analysis' | 'search' | 'deck'>('deck');
  // Each layout mounts only at its own width, so the search panel and the deck panel exist once in
  // the DOM and the shared searchInputRef focuses the visible input (#1305). Null on the server and
  // through hydration: both layouts mount then, and their CSS classes hide one.
  const isDesktop = useMediaQuery('(min-width: 1024px)', null);
  const showDesktop = isDesktop !== false;
  const showMobile = isDesktop !== true;
  // previousMobileView tracks where the user came from before entering search
  const [previousMobileView, setPreviousMobileView] = useState<'analysis' | 'deck'>('deck');
  // activePile controls which pile tab is shown in the deck panel
  const [activePile, setActivePile] = useState<DeckPile>('drawDeck');
  const [deckActionsOpen, setDeckActionsOpen] = useState(false);
  const [mobileTitleEditing, setMobileTitleEditing] = useState(false);
  // missionIndex controls which mission is shown in the mobile carousel
  const [missionIndex, setMissionIndex] = useState(0);

  const missions = currentDeckRows.filter((row) => row.pile === 'mission');

  // The index is clamped only when the number of missions changes, so Previous and Next still
  // reach the empty slots. The count it was last clamped against is kept to see the change in render.
  const [clampedMissionCount, setClampedMissionCount] = useState(missions.length);
  if (missions.length !== clampedMissionCount) {
    setClampedMissionCount(missions.length);
    setMissionIndex(Math.min(missionIndex, Math.max(0, missions.length - 1)));
  }

  // Compute available HQ/reportsto filter options from the deck contents.
  // Regular HQ missions (missiontype='h') use their name as the reportsto key.
  // No-HQ scenarios (Caretaker's Array, Prevent Historical Disruption, Ceti Alpha V)
  // are determined by the combination of missions and ships/events in the draw pile.
  const hqOptions = useMemo((): HqOption[] => getReportsToOptions(currentDeckRows), [currentDeckRows]);

  const compare = (a: string | undefined | null, b: string | undefined | null) => {
    return (a ?? '').localeCompare(b ?? '', 'en', { ignorePunctuation: true });
  };

  const searchInputRef = useRef<HTMLInputElement>(null);

  const searchPile = useCallback(
    (query: string) => {
      setPreviousMobileView(mobileView === 'search' ? previousMobileView : (mobileView as 'analysis' | 'deck'));
      setSearchQuery(query);
      setActiveView('search');
      setMobileView('search');
      requestAnimationFrame(() => searchInputRef.current?.focus());
    },
    [mobileView, previousMobileView],
  );

  const handleSkillSearch = useCallback(
    (skill: string, hq: string | null) => {
      const query =
        hq === 'currentDeck'
          ? `type:personnel skills:${skill} playable:currentDeck`
          : hq
            ? `type:personnel skills:${skill} reportsto:"${hq}"`
            : `type:personnel skills:${skill}`;
      setPreviousMobileView(mobileView === 'search' ? previousMobileView : (mobileView as 'analysis' | 'deck'));
      setSearchQuery(query);
      setActiveView('search');
      setMobileView('search');
      requestAnimationFrame(() => searchInputRef.current?.focus());
    },
    [mobileView, previousMobileView],
  );

  const handleKeywordSearch = useCallback(
    (keyword: string, hq: string | null) => {
      const query =
        hq === 'currentDeck'
          ? `type:personnel keywords:"${keyword}" playable:currentDeck`
          : hq
            ? `type:personnel keywords:"${keyword}" reportsto:"${hq}"`
            : `type:personnel keywords:"${keyword}"`;
      searchPile(query);
    },
    [searchPile],
  );

  const handleSpeciesSearch = useCallback(
    (species: string, hq: string | null) => {
      const query =
        hq === 'currentDeck'
          ? `type:personnel species:"${species}" playable:currentDeck`
          : hq
            ? `type:personnel species:"${species}" reportsto:"${hq}"`
            : `type:personnel species:"${species}"`;
      searchPile(query);
    },
    [searchPile],
  );

  const handleIconSearch = useCallback(
    (icon: string, hq: string | null) => {
      const query =
        hq === 'currentDeck'
          ? `type:personnel icons:"${icon}" playable:currentDeck`
          : hq
            ? `type:personnel icons:"${icon}" reportsto:"${hq}"`
            : `type:personnel icons:"${icon}"`;
      searchPile(query);
    },
    [searchPile],
  );

  const handleAffiliationSearch = useCallback(
    (affiliation: string, hq: string | null) => {
      const query = hq ? `type:personnel affiliation:"${affiliation}" reportsto:"${hq}"` : `type:personnel affiliation:"${affiliation}"`;
      searchPile(query);
    },
    [searchPile],
  );

  const removeMission = useCallback(
    (row: CardDef) => {
      setCurrentDeck((prevState) => ({
        ...prevState,
        [row.collectorsinfo]: {
          count: 0,
          row: { ...row, count: 0 },
        },
      }));
    },
    [setCurrentDeck],
  );

  const missionCount = currentDeckRows.filter((r) => r.pile === 'mission').reduce((s, r) => s + r.count, 0);
  const dilemmaCount = currentDeckRows.filter((r) => r.pile === 'dilemmaPile').reduce((s, r) => s + r.count, 0);
  const drawCount = currentDeckRows.filter((r) => r.pile === 'drawDeck').reduce((s, r) => s + r.count, 0);

  const drawTypeChart = useMemo(() => {
    const countByType = (rows: Array<Record<string, any>>) => {
      const counts: Record<string, number> = {};
      for (const row of rows) {
        if (row.pile === 'drawDeck') {
          counts[row.type] = (counts[row.type] ?? 0) + (row.count ?? 0);
        }
      }
      return counts;
    };
    const primaryCounts = countByType(currentDeckRows);
    const compareCounts = activeCompareDeckRows ? countByType(activeCompareDeckRows) : undefined;
    const seriesCounts = compareCounts ? [primaryCounts, compareCounts] : [primaryCounts];
    const labels = unionSortedLabels(seriesCounts, (a, b) => (primaryCounts[b] ?? 0) - (primaryCounts[a] ?? 0) || a.localeCompare(b));
    const values = unionAlignValues(seriesCounts, labels);
    const series = values.map((v, i) => ({
      label: i === 0 ? '# of Occurrences' : (compareDeckName ?? 'Comparison deck'),
      values: v,
    }));
    return { labels, series };
  }, [currentDeckRows, activeCompareDeckRows, compareDeckName]);

  const searchPanel = (
    <div className="mx-2 mt-4 flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="shrink-0">
        <div className="flex items-start gap-2">
          <div className="flex-1">
            <SearchBar
              ref={searchInputRef}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              variant="styled"
              countLabel={cardCountLabel}
            />
          </div>
          <button
            onClick={() => setViewMode(viewMode === 'image' ? 'list' : 'image')}
            className="btn-icon mt-1 shrink-0"
            title={viewMode === 'image' ? 'Switch to list view' : 'Switch to image view'}
            aria-label={viewMode === 'image' ? 'Switch to list view' : 'Switch to image view'}
          >
            {viewMode === 'image' ? <FaList /> : <FaTh />}
          </button>
        </div>
        <SearchPills searchQuery={searchQuery} setSearchQuery={setSearchQuery} />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {cardDataMessage && (
          <p data-testid="card-data-notice" role="status" className="px-4 py-8 text-center text-text-muted">
            {cardDataMessage}
          </p>
        )}
        <SearchResults
          filteredData={filteredData}
          onCardSelected={incrementIncluded}
          onCardDeselected={decrementIncluded}
          currentDeck={currentDeck}
          withHover={true}
          useWindowScroll={false}
          gridClassName="grid grid-cols-1 lg:grid-cols-2 gap-4"
          viewMode={viewMode}
        />
      </div>
    </div>
  );

  // The trekcc.org page of a loaded Championship deck (#1310).
  const deckSourceLink = deckFile?.source ? (
    <a
      href={deckFile.source}
      target="_blank"
      rel="noopener noreferrer"
      className="shrink-0 text-2xs text-accent hover:underline"
      data-testid="deck-source-link"
    >
      View on trekcc.org
    </a>
  ) : null;

  const deckPanel = (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden px-2 pt-2">
      <Tooltip id="button-tooltip" />

      {/* Mobile compact header (hidden on lg+) */}
      <div className="lg:hidden shrink-0">
        {mobileTitleEditing ? (
          <input
            type="text"
            id="deckTitleMobile"
            placeholder="Set deck title here"
            value={deckTitle}
            autoFocus
            onChange={(e) => setDeckTitle(e.target.value)}
            onBlur={() => setMobileTitleEditing(false)}
            className="bg-white/[0.05] text-text-primary font-body font-bold py-2 px-4 rounded my-0 border border-white/10 w-full placeholder:text-text-disabled focus:outline-hidden focus:border-accent/40"
          />
        ) : (
          <div className="flex items-center space-x-2">
            <button
              className="flex-1 flex items-center gap-2 min-w-0 text-left"
              onClick={() => setMobileTitleEditing(true)}
              aria-label="Edit deck title"
            >
              <span className="text-text-primary font-body font-bold truncate min-w-0">
                {deckTitle || <span className="text-text-disabled">Set deck title here</span>}
              </span>
              <FaPencilAlt className="shrink-0 text-text-disabled text-3xs" />
            </button>
            {deckSourceLink}
            <button className="btn-icon" onClick={openDeckPicker} data-tooltip-id="button-tooltip" data-tooltip-content="Load decks">
              <FaFolderOpen />
            </button>
            <button
              className="btn-icon"
              onClick={() => writeToDrive()}
              data-tooltip-id="button-tooltip"
              data-tooltip-content={savingToGDrive ? 'Saving...' : 'Save to G Drive'}
            >
              <FaSave />
            </button>
            {savedRecently && <span className="text-2xs text-green-400 font-medium">Saved!</span>}
            {savedOffline && savedOfflineNotice}
            {saveError && <span className="text-2xs text-red-400 font-medium">{saveError}</span>}
            {offlineNotice && (
              <span data-testid="offline-notice" className="text-2xs text-text-secondary font-medium">
                {offlineNotice}
              </span>
            )}
            <div className="relative">
              <button
                className="btn-icon"
                onClick={() => setDeckActionsOpen((prev) => !prev)}
                data-tooltip-id="button-tooltip"
                data-tooltip-content="More actions"
                aria-label="More deck actions"
              >
                <FaChevronDown className={`transition-transform ${deckActionsOpen ? 'rotate-180' : ''}`} />
              </button>
              {deckActionsOpen && (
                <div className="absolute right-0 top-full mt-1 z-20 bg-[#131713] border border-white/20 rounded shadow-lg py-1 flex flex-col min-w-[180px]">
                  <button
                    className="flex items-center space-x-3 w-full px-4 py-2 text-2xs hover:bg-white/10 text-left"
                    onClick={() => {
                      clearDeck(resetDeckFile);
                      setDeckActionsOpen(false);
                    }}
                  >
                    <FaFileAlt className="shrink-0" />
                    <span>New deck</span>
                  </button>
                  <label
                    htmlFor="fileInputMobile"
                    className="flex items-center space-x-3 w-full px-4 py-2 text-2xs hover:bg-white/10 cursor-pointer"
                  >
                    <FaFileUpload className="shrink-0" />
                    <span>Load from file</span>
                    <input
                      id="fileInputMobile"
                      type="file"
                      onChange={(e) => {
                        if (!e.target.files) return;
                        const file = e.target.files[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            if (!ev.target?.result) return;
                            handleFileLoad(file.name, ev.target.result as string);
                            setDeckActionsOpen(false);
                          };
                          reader.readAsText(file);
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  <Link
                    href="/import-trekcc"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center space-x-3 w-full px-4 py-2 text-2xs hover:bg-white/10"
                    onClick={() => setDeckActionsOpen(false)}
                  >
                    <FaFileImport className="shrink-0" />
                    <span>Import from TrekCC</span>
                  </Link>
                  <button
                    className="flex items-center space-x-3 w-full px-4 py-2 text-2xs hover:bg-white/10 text-left"
                    onClick={() => {
                      exportLackeyDeckToDisk();
                      setDeckActionsOpen(false);
                    }}
                  >
                    <FaFileExport className="shrink-0" />
                    <span>Export to LackeyCCG</span>
                  </button>
                  <button
                    className="flex items-center space-x-3 w-full px-4 py-2 text-2xs hover:bg-white/10 text-left"
                    onClick={() => shareDeck()}
                    disabled={shareState === 'copying'}
                  >
                    {shareState === 'copying' ? <FaSpinner className="shrink-0 animate-spin" /> : <FaShareAlt className="shrink-0" />}
                    <span>
                      {shareState === 'copying'
                        ? 'Creating...'
                        : shareState === 'copied'
                          ? 'Copied!'
                          : shareState === 'error' && !shareFailure
                            ? shareError
                            : 'Copy share link'}
                    </span>
                  </button>
                  {shareFailure && (
                    <div className="px-4 py-2">{shareFailurePanel('share-error-menu', () => setDeckActionsOpen(false))}</div>
                  )}
                  {shareUrl && (
                    <div className="px-4 py-2">
                      <input
                        className="text-3xs bg-bg-secondary text-text-primary border border-border rounded px-2 py-1 w-full cursor-text"
                        value={shareUrl}
                        readOnly
                        onClick={(e) => e.currentTarget.select()}
                        aria-label="Share link"
                      />
                    </div>
                  )}
                  <Link
                    href={practiceHref}
                    className={`flex items-center space-x-3 w-full px-4 py-2 text-2xs hover:bg-white/10 ${drawDeckEmpty ? 'opacity-50 pointer-events-none' : ''}`}
                    aria-disabled={drawDeckEmpty}
                  >
                    <FaPlayCircle className="shrink-0" />
                    <span>Practice game</span>
                  </Link>
                  {isEarlyAccessUser(session?.user?.email) && (
                    <Link
                      href="/stats"
                      data-testid="stats-link"
                      className="flex items-center space-x-3 w-full px-4 py-2 text-2xs hover:bg-white/10"
                    >
                      <FaChartLine className="shrink-0" />
                      <span>Stats</span>
                    </Link>
                  )}
                  <Link
                    href="/settings"
                    data-testid="settings-link"
                    className="flex items-center space-x-3 w-full px-4 py-2 text-2xs hover:bg-white/10"
                  >
                    <FaCog className="shrink-0" />
                    <span>Settings</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Desktop full header (hidden below lg) */}
      <div className="hidden lg:block shrink-0">
        <div className="flex flex-col space-y-2">
          <div className="flex justify-start space-x-2">
            <input
              type="text"
              id="deckTitle"
              placeholder="Set deck title here"
              value={deckTitle}
              onChange={(e) => {
                setDeckTitle(e.target.value);
              }}
              className="bg-white/[0.05] text-text-primary font-body font-bold py-2 px-4 rounded my-0 border border-white/10 w-full placeholder:text-text-disabled focus:outline-hidden focus:border-accent/40"
            />
          </div>
          {deckSourceLink}
          <div className="flex justify-start items-center space-x-2">
            <button
              className="btn-icon"
              onClick={() => clearDeck(resetDeckFile)}
              data-tooltip-id="button-tooltip"
              data-tooltip-content="Start a new deck (your saved decks are not affected)"
            >
              <FaFileAlt />
            </button>
            <DeckUploader onFilesLoad={handleFilesLoad} />
            <Link
              href="/import-trekcc"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-icon flex items-center justify-center"
              data-tooltip-id="button-tooltip"
              data-tooltip-content="Import a deck from TrekCC.org"
            >
              <FaFileImport />
            </Link>
            <button
              className="btn-icon"
              onClick={exportLackeyDeckToDisk}
              data-tooltip-id="button-tooltip"
              data-tooltip-content="Export the current deck to a LackeyCCG file"
            >
              <FaFileExport />
            </button>
            <button
              className="btn-icon"
              onClick={shareDeck}
              disabled={shareState === 'copying'}
              data-tooltip-id="button-tooltip"
              data-tooltip-content={shareState === 'copying' ? 'Creating share link...' : 'Copy share link to clipboard'}
            >
              {shareState === 'copying' ? <FaSpinner className="animate-spin" /> : <FaShareAlt />}
            </button>
            {shareState === 'copied' && <span className="text-2xs text-green-400 font-medium">Copied!</span>}
            {shareUrl && (
              <input
                className="text-3xs bg-bg-secondary text-text-primary border border-border rounded px-2 py-1 w-72 cursor-text"
                value={shareUrl}
                readOnly
                onClick={(e) => e.currentTarget.select()}
                aria-label="Share link"
              />
            )}
            {shareState === 'error' && !shareFailure && shareError && (
              <span className="text-2xs text-red-400 font-medium">{shareError}</span>
            )}
            <Link
              href={practiceHref}
              className={`btn-icon flex items-center justify-center ${drawDeckEmpty ? 'opacity-50 pointer-events-none' : ''}`}
              data-tooltip-id="button-tooltip"
              data-tooltip-content="Practice game"
              aria-label="Practice game"
              aria-disabled={drawDeckEmpty}
            >
              <FaPlayCircle />
            </Link>
            {isEarlyAccessUser(session?.user?.email) && (
              <Link
                href="/stats"
                className="btn-icon flex items-center justify-center"
                data-tooltip-id="button-tooltip"
                data-tooltip-content="Stats"
                aria-label="Stats"
                data-testid="stats-link-desktop"
              >
                <FaChartLine />
              </Link>
            )}
            <Link
              href="/settings"
              className="btn-icon flex items-center justify-center"
              data-tooltip-id="button-tooltip"
              data-tooltip-content="Settings"
              aria-label="Settings"
              data-testid="settings-link-desktop"
            >
              <FaCog />
            </Link>
            <button className="btn-icon" onClick={openDeckPicker} data-tooltip-id="button-tooltip" data-tooltip-content="Load decks">
              <FaFolderOpen />
            </button>
            <button
              className="btn-icon"
              onClick={() => writeToDrive()}
              data-tooltip-id="button-tooltip"
              data-tooltip-content={savingToGDrive ? 'Saving...' : 'Save to G Drive'}
            >
              <FaSave />
            </button>
            {savedRecently && <span className="text-2xs text-green-400 font-medium">Saved!</span>}
            {savedOffline && savedOfflineNotice}
            {saveError && <span className="text-2xs text-red-400 font-medium">{saveError}</span>}
            {offlineNotice && (
              <span data-testid="offline-notice" className="text-2xs text-text-secondary font-medium">
                {offlineNotice}
              </span>
            )}
          </div>
          {shareFailure && shareFailurePanel('share-error-desktop')}
        </div>
      </div>
      {/* Nested pile tabs */}
      <div className="flex shrink-0 border-b border-white/[0.06] mt-2">
        {(
          [
            { key: 'mission', label: 'Missions', count: missionCount },
            { key: 'dilemmaPile', label: 'Dilemmas', count: dilemmaCount },
            { key: 'drawDeck', label: 'Draw', count: drawCount },
          ] as const
        ).map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setActivePile(key)}
            className={`flex-1 py-2 text-2xs transition-colors ${
              activePile === key ? 'text-accent border-b-2 border-accent' : 'text-text-muted hover:text-text-secondary'
            }`}
          >
            {label} ({count})
          </button>
        ))}
      </div>

      {/* Active pile content - scrollable, with floating plus button */}
      <div className="flex-1 min-h-0 relative">
        <button
          onClick={() => {
            if (activePile === 'mission') searchPile('type:mission');
            else if (activePile === 'dilemmaPile') searchPile('type:dilemma');
            else searchPile('-type:mission -type:dilemma');
          }}
          className="btn-icon text-2xs absolute top-1 right-3 z-10"
          title={`Search ${activePile === 'mission' ? 'Missions' : activePile === 'dilemmaPile' ? 'Dilemmas' : 'Draw pile'}`}
        >
          <FaPlus />
        </button>
        <div className="h-full overflow-y-auto">
          {activePile === 'mission' && (
            <DeckListPile
              pileName="Missions"
              cardsForPile={currentDeckRows.filter((row) => row.pile === 'mission')}
              incrementIncluded={incrementIncluded}
              decrementIncluded={decrementIncluded}
              sortBy={(r1: CardDef, r2: CardDef) => compare(r1.missiontype, r2.missiontype)}
              collapsed={false}
            />
          )}
          {activePile === 'dilemmaPile' && (
            <DeckListPile
              pileName="Dilemmas"
              cardsForPile={currentDeckRows.filter((row) => row.pile === 'dilemmaPile')}
              decrementIncluded={decrementIncluded}
              incrementIncluded={incrementIncluded}
              sortBy={(r1: CardDef, r2: CardDef) =>
                r1.dilemmatype === r2.dilemmatype ? compare(r1.name, r2.name) : compare(r1.dilemmatype, r2.dilemmatype)
              }
              collapsed={false}
            />
          )}
          {activePile === 'drawDeck' && (
            <DeckListPile
              pileName="Draw"
              cardsForPile={currentDeckRows.filter((row) => row.pile === 'drawDeck')}
              sortBy={(r1: CardDef, r2: CardDef) => (r1.type === r2.type ? compare(r1.name, r2.name) : compare(r1.type, r2.type))}
              incrementIncluded={incrementIncluded}
              decrementIncluded={decrementIncluded}
              collapsed={false}
            />
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="bg-gradient-page font-body text-text-primary">
      <div className="flex flex-col lg:flex-row h-[100dvh] overflow-hidden">
        {/* Desktop left panel - always visible on lg+ */}
        {showDesktop && (
          <div className="hidden lg:flex flex-col lg:w-1/4 bg-[#131713] border-r border-white/[0.06] overflow-hidden">
            {/* Desktop tab bar */}
            <div className="flex shrink-0 border-b border-white/[0.06]">
              <button
                onClick={() => setActiveView('search')}
                className={`flex-1 flex items-center justify-center gap-2 py-3 text-2xs transition-colors ${
                  activeView === 'search' ? 'text-accent border-b-2 border-accent' : 'text-text-muted hover:text-text-secondary'
                }`}
              >
                <FaSearch className="text-3xs" />
                Search
              </button>
              <button
                onClick={() => setActiveView('deck')}
                className={`flex-1 flex items-center justify-center gap-2 py-3 text-2xs transition-colors ${
                  activeView === 'deck' ? 'text-accent border-b-2 border-accent' : 'text-text-muted hover:text-text-secondary'
                }`}
              >
                <FaList className="text-3xs" />
                Deck{isDirty && <span className="text-yellow-400 font-bold"> *</span>}
              </button>
            </div>

            {activeView === 'search' ? searchPanel : deckPanel}
          </div>
        )}

        {/* Main content area */}
        <div className={`grow lg:w-3/4 overflow-y-scroll pb-16 lg:pb-0 ${mobileView !== 'analysis' ? 'hidden lg:block' : ''}`}>
          {/* Mobile-only header for Analysis tab: title + controls in one row, matching the deck tab */}
          <div className="lg:hidden shrink-0 border-b border-border bg-bg-secondary px-2 py-2">
            {mobileTitleEditing ? (
              <input
                type="text"
                id="deckTitleAnalysisMobile"
                placeholder="Set deck title here"
                value={deckTitle}
                autoFocus
                onChange={(e) => setDeckTitle(e.target.value)}
                onBlur={() => setMobileTitleEditing(false)}
                className="bg-white/[0.05] text-text-primary font-body font-bold py-2 px-4 rounded my-0 border border-white/10 w-full placeholder:text-text-disabled focus:outline-hidden focus:border-accent/40"
              />
            ) : (
              <div className="flex items-center space-x-2">
                <button
                  className="flex-1 flex items-center gap-2 min-w-0 text-left"
                  onClick={() => setMobileTitleEditing(true)}
                  aria-label="Edit deck title"
                >
                  <span className="text-text-primary font-body font-bold truncate min-w-0">
                    {deckTitle || <span className="text-text-disabled">Set deck title here</span>}
                  </span>
                  <FaPencilAlt className="shrink-0 text-text-disabled text-3xs" />
                </button>
                <button
                  className={`btn-icon ${compareDeckName ? 'text-accent' : ''}`}
                  onClick={() => (compareDeckName ? clearCompareDeck() : openComparePicker())}
                  aria-label={compareDeckName ? `Comparing to ${compareDeckName}, tap to clear` : 'Compare deck'}
                  data-tooltip-id="button-tooltip"
                  data-tooltip-content={compareDeckName ? `Comparing to ${compareDeckName} — tap to clear` : 'Compare deck'}
                >
                  <FaBalanceScale />
                </button>
                <button
                  className="btn-icon"
                  onClick={shareDeck}
                  disabled={shareState === 'copying'}
                  data-tooltip-id="button-tooltip"
                  data-tooltip-content={shareState === 'copying' ? 'Creating share link...' : 'Copy share link to clipboard'}
                >
                  {shareState === 'copying' ? <FaSpinner className="animate-spin" /> : <FaShareAlt />}
                </button>
                <button
                  className="btn-icon"
                  onClick={() => writeToDrive()}
                  data-tooltip-id="button-tooltip"
                  data-tooltip-content={savingToGDrive ? 'Saving...' : 'Save to G Drive'}
                >
                  <FaSave />
                </button>
              </div>
            )}
            {(savedRecently ||
              savedOffline ||
              saveError ||
              offlineNotice ||
              shareState === 'copied' ||
              (shareState === 'error' && !shareFailure && shareError)) && (
              <div className="flex items-center gap-2 pt-1">
                {savedRecently && <span className="text-2xs text-green-400 font-medium">Saved!</span>}
                {savedOffline && savedOfflineNotice}
                {shareState === 'copied' && <span className="text-2xs text-green-400 font-medium">Copied!</span>}
                {saveError && <span className="text-2xs text-red-400 font-medium">{saveError}</span>}
                {offlineNotice && <span className="text-2xs text-text-secondary font-medium">{offlineNotice}</span>}
                {shareState === 'error' && !shareFailure && shareError && (
                  <span className="text-2xs text-red-400 font-medium">{shareError}</span>
                )}
              </div>
            )}
            {shareFailure && <div className="pt-1">{shareFailurePanel('share-error-analysis')}</div>}
            {shareUrl && (
              <div className="pt-2">
                <input
                  className="text-3xs bg-bg-secondary text-text-primary border border-border rounded px-2 py-1 w-full cursor-text"
                  value={shareUrl}
                  readOnly
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Share link"
                />
              </div>
            )}
          </div>
          {/* Desktop-only compare deck toolbar for the Analysis tab */}
          <div className="hidden lg:flex items-center gap-2 px-4 py-2 border-b border-border bg-bg-secondary">
            {compareDeckName ? (
              <>
                <FaBalanceScale className="shrink-0 text-text-muted" />
                <span className="flex-1 min-w-0 truncate text-2xs text-text-muted">
                  Comparing to <span className="text-text-primary">{compareDeckName}</span>
                </span>
                <button
                  className="btn-icon"
                  onClick={clearCompareDeck}
                  aria-label="Clear comparison deck"
                  data-tooltip-id="button-tooltip"
                  data-tooltip-content="Clear comparison deck"
                >
                  <FaTimes />
                </button>
              </>
            ) : (
              <Button variant="secondary" onClick={openComparePicker}>
                <FaBalanceScale />
                Compare deck
              </Button>
            )}
          </div>
          <div className="container mx-auto p-4">
            {/* Desktop: horizontal scroll row */}
            <div className="hidden lg:flex space-x-4 overflow-x-scroll">
              {Array.from({ length: 5 }, (_, i) => missions[i] ?? null).map((row, i) =>
                row ? (
                  <div key={row.collectorsinfo} className="shrink-0 flex flex-col items-center w-56">
                    <div className="relative group w-full">
                      <img
                        src={cardImageUrl(row)}
                        onError={showCardMissing}
                        width={165}
                        height={229}
                        loading="lazy"
                        alt={row.name}
                        className="w-56 h-auto rounded-lg block"
                      />
                      <div className="absolute inset-0 rounded-lg shadow-[inset_0_0_0_6px_black] pointer-events-none" />
                      <button
                        onClick={() => removeMission(row)}
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white text-3xs flex items-center justify-center opacity-30 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-red-600/80"
                        aria-label={`Remove ${row.name}`}
                        title={`Remove ${row.name}`}
                      >
                        ×
                      </button>
                    </div>
                    <MissionBranchSelector
                      missionName={row.name}
                      parsed={parsedMissionReqs[row.name] ?? { mandatory: {}, orBranches: null }}
                      selected={missionBranchSelections[row.name] ?? null}
                      onChange={(idx) => setMissionBranchSelections((prev) => ({ ...prev, [row.name]: idx }))}
                    />
                  </div>
                ) : (
                  <div
                    key={`empty-${i}`}
                    className="shrink-0 w-56 rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 p-3"
                    style={{ aspectRatio: '165/229' }}
                  >
                    <span className="text-3xs text-text-secondary mb-1">Add mission</span>
                    <Button variant="secondary" size="sm" onClick={() => searchPile('type:mission missiontype:h')} className="w-full">
                      HQ
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => searchPile('type:mission -missiontype:h')} className="w-full">
                      Any non-HQ
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => searchPile('type:mission missiontype:s')} className="w-full">
                      Space
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => searchPile('type:mission missiontype:p')} className="w-full">
                      Planet
                    </Button>
                  </div>
                ),
              )}
            </div>

            {/* Mobile: single-card carousel */}
            <div className="lg:hidden">
              <div className="flex items-center justify-center gap-3">
                <button onClick={() => setMissionIndex((i) => (i - 1 + 5) % 5)} className="text-2xl px-2" aria-label="Previous mission">
                  ‹
                </button>
                {missions[missionIndex] ? (
                  <div className="relative shrink-0">
                    <img
                      src={cardImageUrl(missions[missionIndex])}
                      onError={showCardMissing}
                      width={165}
                      height={229}
                      loading="lazy"
                      alt={missions[missionIndex].name}
                      className="w-72 h-auto rounded-lg block"
                    />
                    <div className="absolute inset-0 rounded-lg shadow-[inset_0_0_0_6px_black] pointer-events-none" />
                    <button
                      onClick={() => removeMission(missions[missionIndex])}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white text-2xs flex items-center justify-center hover:bg-red-600/80"
                      aria-label={`Remove ${missions[missionIndex].name}`}
                      title={`Remove ${missions[missionIndex].name}`}
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <div
                    className="shrink-0 w-72 rounded-lg border-2 border-dashed border-border flex flex-col items-center justify-center gap-2 p-4"
                    style={{ aspectRatio: '165/229' }}
                  >
                    <span className="text-3xs text-text-secondary mb-1">Add mission</span>
                    <Button variant="secondary" size="sm" onClick={() => searchPile('type:mission missiontype:h')} className="w-full">
                      HQ
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => searchPile('type:mission -missiontype:h')} className="w-full">
                      Any non-HQ
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => searchPile('type:mission missiontype:s')} className="w-full">
                      Space
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => searchPile('type:mission missiontype:p')} className="w-full">
                      Planet
                    </Button>
                  </div>
                )}
                <button onClick={() => setMissionIndex((i) => (i + 1) % 5)} className="text-2xl px-2" aria-label="Next mission">
                  ›
                </button>
              </div>
              <p className="text-3xs text-center text-text-secondary mt-2">{missionIndex + 1} / 5</p>
              {missions[missionIndex] && (
                <MissionBranchSelector
                  missionName={missions[missionIndex].name}
                  parsed={parsedMissionReqs[missions[missionIndex].name] ?? { mandatory: {}, orBranches: null }}
                  selected={missionBranchSelections[missions[missionIndex].name] ?? null}
                  onChange={(idx) =>
                    setMissionBranchSelections((prev) => ({
                      ...prev,
                      [missions[missionIndex].name]: idx,
                    }))
                  }
                />
              )}
            </div>
          </div>

          <CollapsibleSection
            title="Personnel skills"
            isCollapsed={analysisCollapsed['Personnel skills'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, 'Personnel skills': !(prev['Personnel skills'] ?? true) }))}
          >
            <SkillsChart
              currentDeckRows={currentDeckRows}
              missionRequirements={aggregatedMissionReqs}
              onSkillSearch={handleSkillSearch}
              hqOptions={hqOptions}
              compareDeckRows={activeCompareDeckRows}
            />
          </CollapsibleSection>

          <CollapsibleSection
            title="Keywords"
            isCollapsed={analysisCollapsed['Keywords'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, Keywords: !(prev['Keywords'] ?? true) }))}
          >
            <PileAggregate
              currentDeckRows={currentDeckRows}
              characteristicName="keywords"
              filterFunction={(row) => row.pile === 'drawDeck' && row.type === 'personnel'}
              splitFunction={(keywords) =>
                keywords
                  .split('.')
                  .map((k) => k.trim())
                  .filter((k) => k.length > 0)
              }
              assembleCounts={(counts, keyword, count) => {
                counts[keyword] = (counts[keyword] || 0) + count;
                return counts;
              }}
              compareDeckRows={activeCompareDeckRows}
            >
              {([keyword, count], compareCount) => (
                <KeywordBadge
                  key={keyword}
                  keyword={keyword}
                  count={count}
                  compareCount={compareCount}
                  onSearch={handleKeywordSearch}
                  hqOptions={hqOptions}
                />
              )}
            </PileAggregate>
          </CollapsibleSection>

          <CollapsibleSection
            title="Species"
            isCollapsed={analysisCollapsed['Species'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, Species: !(prev['Species'] ?? true) }))}
          >
            <PileAggregate
              currentDeckRows={currentDeckRows}
              characteristicName="species"
              filterFunction={(row) => row.pile === 'drawDeck' && row.type === 'personnel'}
              splitFunction={(species) =>
                species
                  .split('/')
                  .map((s) => s.trim())
                  .filter((s) => s.length > 0)
              }
              assembleCounts={(counts, species, count) => {
                counts[species] = (counts[species] || 0) + count;
                return counts;
              }}
              compareDeckRows={activeCompareDeckRows}
            >
              {([species, count], compareCount) => (
                <SpeciesBadge
                  key={species}
                  species={species}
                  count={count}
                  compareCount={compareCount}
                  onSearch={handleSpeciesSearch}
                  hqOptions={hqOptions}
                />
              )}
            </PileAggregate>
          </CollapsibleSection>

          <CollapsibleSection
            title="Affiliation"
            isCollapsed={analysisCollapsed['Affiliation'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, Affiliation: !(prev['Affiliation'] ?? true) }))}
          >
            <PileAggregate
              currentDeckRows={currentDeckRows}
              characteristicName="affiliation"
              filterFunction={(row) => row.pile === 'drawDeck' && row.type === 'personnel'}
              splitFunction={(affiliation) => [affiliation]}
              assembleCounts={(counts, affiliation, count) => {
                counts[affiliation] = (counts[affiliation] || 0) + count;
                return counts;
              }}
              compareDeckRows={activeCompareDeckRows}
            >
              {([affiliation, count], compareCount) => (
                <AffiliationBadge
                  key={affiliation}
                  affiliation={affiliation}
                  count={count}
                  compareCount={compareCount}
                  onSearch={handleAffiliationSearch}
                  hqOptions={hqOptions}
                />
              )}
            </PileAggregate>
          </CollapsibleSection>

          <CollapsibleSection
            title="Icons"
            isCollapsed={analysisCollapsed['Icons'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, Icons: !(prev['Icons'] ?? true) }))}
          >
            <PileAggregate
              currentDeckRows={currentDeckRows}
              characteristicName="icons"
              filterFunction={(row) => row.pile === 'drawDeck' && row.type === 'personnel'}
              splitFunction={(keywords) =>
                keywords
                  .split(/[\[\]]/)
                  .map((k) => k.trim())
                  .filter((k) => k.length > 0)
              }
              assembleCounts={(counts, icon, count) => {
                counts[icon] = (counts[icon] || 0) + count;
                return counts;
              }}
              compareDeckRows={activeCompareDeckRows}
            >
              {([icon, count], compareCount) => (
                <IconPill
                  key={icon}
                  icon={icon}
                  count={count}
                  compareCount={compareCount}
                  onSearch={handleIconSearch}
                  hqOptions={hqOptions}
                />
              )}
            </PileAggregate>
          </CollapsibleSection>

          <CollapsibleSection
            title="Costs"
            isCollapsed={analysisCollapsed['Costs'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, Costs: !(prev['Costs'] ?? true) }))}
          >
            <div className="flex flex-col lg:flex-row">
              <div className="w-full lg:w-1/2 lg:flex-row">
                <span className="text-base font-bold mt-4 mb-2 block text-text-secondary">Draw Deck</span>
                <PileAggregateCostChart decks={costAttributeDecks} filterFunction={(row) => row.pile === 'drawDeck'} />
              </div>
              <div className="w-full lg:w-1/2 lg:flex-row">
                <span className="text-base font-bold mt-4 mb-2 block text-text-secondary">Dilemma Pile</span>
                <PileAggregateCostChart decks={costAttributeDecks} filterFunction={(row) => row.pile === 'dilemmaPile'} />
              </div>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Attributes"
            isCollapsed={analysisCollapsed['Attributes'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, Attributes: !(prev['Attributes'] ?? true) }))}
          >
            <div className="flex flex-col lg:flex-row">
              {(['integrity', 'cunning', 'strength'] as const).map((attr) => (
                <div key={attr} className="w-full lg:w-1/3">
                  <span className="text-base font-bold mt-4 mb-2 block text-text-secondary capitalize">{attr}</span>
                  <PileAggregateAttributeChart
                    decks={costAttributeDecks}
                    filterFunction={(row) => row.pile === 'drawDeck' && row.type === 'personnel'}
                    attribute={attr}
                  />
                </div>
              ))}
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            title="Card types"
            isCollapsed={analysisCollapsed['Card types'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, 'Card types': !(prev['Card types'] ?? true) }))}
          >
            <BarChart labels={drawTypeChart.labels} series={drawTypeChart.series} />
          </CollapsibleSection>

          <CollapsibleSection
            title="Dilemma types"
            isCollapsed={analysisCollapsed['Dilemma types'] ?? true}
            onToggle={() => setAnalysisCollapsed((prev) => ({ ...prev, 'Dilemma types': !(prev['Dilemma types'] ?? true) }))}
          >
            <PileAggregateDilemmaTypeChart
              currentDeckRows={currentDeckRows}
              compareDeckRows={activeCompareDeckRows}
              compareLabel={compareDeckName ?? undefined}
            />
          </CollapsibleSection>
        </div>
      </div>

      {/* Mobile: Full-page search view */}
      {showMobile && mobileView === 'search' && (
        <div className="lg:hidden fixed inset-x-0 top-0 bottom-14 z-20 bg-[#131713] flex flex-col">
          <div className="shrink-0 flex items-center px-2 pt-2">
            <button
              onClick={() => setMobileView(previousMobileView)}
              className="flex items-center gap-1 text-2xs text-text-muted hover:text-text-secondary"
              aria-label={previousMobileView === 'analysis' ? 'Back to analysis' : 'Back to deck'}
            >
              <FaChevronLeft className="text-3xs" /> {previousMobileView === 'analysis' ? 'Back to analysis' : 'Back to deck'}
            </button>
          </div>
          {searchPanel}
        </div>
      )}

      {/* Mobile: Full-page deck view */}
      {showMobile && mobileView === 'deck' && (
        <div className="lg:hidden fixed inset-x-0 top-0 bottom-14 z-20 bg-[#131713] flex flex-col">{deckPanel}</div>
      )}

      {/* Mobile: Persistent tab bar */}
      {showMobile && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 flex bg-[#131713] border-t border-white/[0.06]">
          <button
            onClick={() => setMobileView('analysis')}
            className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-3xs transition-colors ${
              mobileView === 'analysis' ? 'text-accent' : 'text-text-muted'
            }`}
          >
            <FaChartBar className="text-xs" />
            <span>Analysis</span>
          </button>
          <button
            onClick={() => setMobileView('search')}
            className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-3xs transition-colors ${
              mobileView === 'search' ? 'text-accent' : 'text-text-muted'
            }`}
          >
            <FaSearch className="text-xs" />
            <span>Search</span>
          </button>
          <button
            onClick={() => setMobileView('deck')}
            className={`flex-1 flex flex-col items-center py-2 gap-0.5 text-3xs transition-colors ${
              mobileView === 'deck' ? 'text-accent' : 'text-text-muted'
            }`}
          >
            <FaList className="text-xs" />
            <span>Deck{isDirty && <span className="text-yellow-400 font-bold"> *</span>}</span>
          </button>
        </div>
      )}

      {shareLoadError && (
        <div className="fixed top-2 inset-x-0 z-50 flex justify-center px-4">
          <div className="bg-red-900/90 border border-red-700 text-red-100 text-2xs rounded-md px-4 py-2 shadow-xl flex items-center gap-3">
            <span>{shareLoadError}</span>
            <button onClick={() => setShareLoadError(null)} className="text-red-200 hover:text-white" aria-label="Dismiss">
              <FaTimes />
            </button>
          </div>
        </div>
      )}

      {(missingCards > 0 || titleLimitNotice || showOverLimit || showBrokenRules) && (
        <div className="fixed top-14 inset-x-0 z-50 flex flex-col items-center gap-2 px-4">
          {missingCards > 0 && (
            <div
              role="status"
              data-testid="deck-missing-cards-warning"
              className="bg-amber-900/90 border border-amber-700 text-amber-100 text-2xs rounded-md px-4 py-2 shadow-xl flex items-center gap-3"
            >
              <span>{missingCardsMessage(missingCards)}</span>
              <PlaytestSignInHint />
              <button onClick={dismissMissingCards} className="text-amber-200 hover:text-white" aria-label="Dismiss">
                <FaTimes />
              </button>
            </div>
          )}
          {titleLimitNotice && (
            <div
              role="status"
              data-testid="deck-title-limit-notice"
              className="bg-amber-900/90 border border-amber-700 text-amber-100 text-2xs rounded-md px-4 py-2 shadow-xl flex items-center gap-3"
            >
              <span>{titleLimitMessage(titleLimitNotice)}</span>
              <button onClick={dismissTitleLimitNotice} className="text-amber-200 hover:text-white" aria-label="Dismiss">
                <FaTimes />
              </button>
            </div>
          )}
          {showOverLimit && (
            <div
              role="status"
              data-testid="deck-over-title-limit-warning"
              className="bg-amber-900/90 border border-amber-700 text-amber-100 text-2xs rounded-md px-4 py-2 shadow-xl flex items-center gap-3"
            >
              <span>{overLimitMessage}</span>
              <button
                onClick={() => setDismissedOverLimit(overLimitMessage)}
                className="text-amber-200 hover:text-white"
                aria-label="Dismiss"
              >
                <FaTimes />
              </button>
            </div>
          )}
          {showBrokenRules && (
            <div
              role="status"
              data-testid="deck-headquarters-rule-warning"
              className="bg-amber-900/90 border border-amber-700 text-amber-100 text-2xs rounded-md px-4 py-2 shadow-xl flex items-center gap-3"
            >
              <span className="whitespace-pre-line">{brokenRulesMessage}</span>
              <button
                onClick={() => setDismissedBrokenRules(brokenRulesMessage)}
                className="text-amber-200 hover:text-white"
                aria-label="Dismiss"
              >
                <FaTimes />
              </button>
            </div>
          )}
        </div>
      )}

      {pendingShareWarning && (
        // The X, the backdrop and Escape go back to the previous deck, as the quiet action does (#3130).
        <Dialog
          onClose={dismissPendingShare}
          label="A shared deck is ready to load"
          backdropLabel="Close the shared deck warning"
          title="A shared deck is ready to load"
          maxWidth="28rem"
          footer={
            <div className="flex flex-col gap-2">
              <Button variant="secondary" className="w-full" onClick={dismissPendingShare}>
                Go back to my previous deck to save
              </Button>
              <Button
                variant="primary"
                className="w-full"
                onClick={() => {
                  handleFileLoad(pendingShareTitle || 'shared-deck', pendingShareContent!);
                  setPendingShareContent(null);
                  setPendingShareTitle(null);
                  setPendingShareWarning(false);
                }}
              >
                I&apos;m ready to load this awesome shared deck
              </Button>
            </div>
          }
        >
          <p className="text-text-secondary text-2xs">
            Loading this deck will replace your current deck in the browser. Save to Google Drive or export your deck first if you want to
            keep it.
          </p>
        </Dialog>
      )}

      {pendingDriveWarning && (
        // The X, the backdrop and Escape keep the current deck, as the quiet action does (#3130).
        <Dialog
          onClose={cancelPendingDriveFile}
          label={`Open ${pendingDriveFileName}?`}
          backdropLabel="Close the open deck warning"
          title={`Open ${pendingDriveFileName}?`}
          maxWidth="28rem"
          footer={
            <div className="flex flex-col gap-2">
              <Button variant="secondary" className="w-full" onClick={cancelPendingDriveFile}>
                Keep my current deck
              </Button>
              <Button variant="primary" className="w-full" onClick={confirmPendingDriveFile}>
                Open {pendingDriveFileName}
              </Button>
            </div>
          }
        >
          <p className="text-text-secondary text-2xs">
            Opening this deck will replace your current deck in the browser. Save to Google Drive or export your deck first if you want to
            keep it.
          </p>
        </Dialog>
      )}

      {driveConflict && (
        <DriveConflictDialog
          deckTitle={deckTitle}
          onOverwrite={overwriteDriveCopy}
          onSaveUnderTitle={saveConflictUnderTitle}
          onCancel={cancelDriveConflict}
        />
      )}

      {showDrivePicker && (
        <DrivePickerModal
          driveFiles={driveFiles}
          showChampionshipDecks={showChampionshipDecks}
          championshipEvents={championshipEvents}
          showBeginnerDecks={showBeginnerDecks}
          beginnerDecks={beginnerDecks}
          loadDriveFile={drivePickerMode === 'compare' ? fetchCompareDriveFile : fetchDriveFile}
          deleteDriveFile={deleteDriveFile}
          onRenameFile={renameDriveFile}
          onCreateFolder={createDriveFolder}
          browsedFolder={browsedFolder}
          onBrowseFolder={setBrowsedFolder}
          onMoveFile={moveDriveFile}
          inProgress={loadingFromGDrive}
          onClose={closeDrivePicker}
          isSignedIn={!!session}
          hasDriveScope={session?.hasDriveScope ?? false}
          driveAccessExpired={session?.driveAccessExpired ?? false}
          offline={!online}
          pendingSaves={pendingSaves}
          onLoadPendingSave={drivePickerMode === 'load' ? loadPendingSave : undefined}
          offlineDecks={offlineDecks}
          onLoadOfflineDeck={drivePickerMode === 'load' ? loadOfflineDeck : undefined}
          mode={drivePickerMode}
          onSignIn={() =>
            signIn(
              'google',
              { callbackUrl: `/decks?openPicker=true&pickerMode=${drivePickerMode}` },
              { scope: 'openid profile email https://www.googleapis.com/auth/drive.appdata', include_granted_scopes: 'true' },
            )
          }
        />
      )}

      {showSaveAsDialog && (
        <SaveAsDialog
          deckTitle={deckTitle}
          driveFiles={driveFiles}
          inProgress={loadingFromGDrive}
          onConfirm={confirmSaveAs}
          onCreateFolder={createDriveFolder}
          onClose={cancelSaveAs}
        />
      )}

      {showBulkSaveAsDialog && bulkImportPending && (
        <SaveAsDialog
          deckTitle={`${bulkImportPending.length} decks`}
          driveFiles={driveFiles}
          inProgress={loadingFromGDrive}
          onConfirm={confirmBulkSaveAs}
          onCreateFolder={createDriveFolder}
          onClose={cancelBulkSaveAs}
        />
      )}

      {bulkImportStatus !== 'idle' && (
        // While the decks save, the X, the backdrop and Escape do nothing (#3130): the saves run on, and a closed dialog
        // would hide their results. Once all are done, they close it as the Close button does.
        <Dialog
          onClose={() => {
            if (bulkImportStatus === 'done') closeBulkImportResults();
          }}
          label="Importing decks from disk"
          backdropLabel="Close the import results"
          title="Importing decks from disk"
          maxWidth="28rem"
          footer={
            bulkImportStatus === 'done' ? (
              <Button variant="primary" className="w-full" onClick={closeBulkImportResults}>
                Close
              </Button>
            ) : undefined
          }
        >
          {bulkImportStatus === 'saving' && bulkImportResults.length === 0 && (
            <p className="text-text-secondary text-2xs mb-4">Saving decks to Google Drive&hellip;</p>
          )}
          {bulkImportError && <p className="text-danger-light text-2xs mb-4">{bulkImportError}</p>}
          {(bulkImportResults.length > 0 || bulkImportSkipped.length > 0) && (
            <ul className="space-y-2 mb-2 text-2xs">
              {bulkImportResults.map((r, i) => (
                <li key={`bulk-result-${i}`} className="flex justify-between border-b border-white/10 pb-1">
                  <span>
                    {r.title}
                    {r.status === 'failed' && r.error && <span className="block text-3xs text-danger-light">{r.error}</span>}
                  </span>
                  <span
                    className={r.status === 'failed' ? 'text-danger-light' : r.status === 'updated' ? 'text-text-secondary' : 'text-accent'}
                  >
                    {r.status}
                  </span>
                </li>
              ))}
              {bulkImportSkipped.map((s, i) => (
                <li key={`bulk-skipped-${i}`} className="flex justify-between border-b border-white/10 pb-1">
                  <span>
                    {s.name}
                    <span className="block text-3xs text-danger-light">{s.error}</span>
                  </span>
                  <span className="text-danger-light">skipped</span>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      )}
    </div>
  );
}
