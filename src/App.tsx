import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { AdminLogo } from './components/AdminLogo';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ToastContainer, type ToastMessage } from './components/Toast';
import { LANGUAGE_OPTIONS, uiText } from './lib/i18n';
import { localStore } from './lib/localStore';
import { supabaseApi } from './lib/supabaseApi';
import { prepareLocalData, reloadFullSnapshot } from './lib/syncEngine';
import {
  generateUuidHex,
  newStopDraft,
  normalizePlaceText,
  placeDisplayName,
} from './lib/utils';
import { AdvertisementTab } from './screens/AdvertisementTab';
import { AnalyticsTab } from './screens/AnalyticsTab';
import { BusDirectoryScreen, BusOperatorFormScreen } from './screens/BusDirectoryScreen';
import { ErrorsScreen } from './screens/ErrorsScreen';
import { FindRouteScreen } from './screens/FindRouteScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { LoginScreen } from './screens/LoginScreen';
import { OperationsHome } from './screens/OperationsHome';
import {
  PlaceDetailScreen,
  PlaceEditorScreen,
  PlaceListScreen,
  PlacePreviewScreen,
} from './screens/PlaceScreens';
import { RecycleBinScreen } from './screens/RecycleBinScreen';
import { ReviewCenterScreen, ReviewRequestEditorScreen } from './screens/ReviewCenterScreen';
import { RouteDetailScreen } from './screens/RouteDetailScreen';
import { RouteEditorScreen } from './screens/RouteEditorScreen';
import { RouteListScreen } from './screens/RouteListScreen';
import { RoutePreviewScreen } from './screens/RoutePreviewScreen';
import type {
  BusOperator,
  HomeTab,
  PlaceEditorState,
  PlaceRow,
  ReviewItem,
  ReviewStatus,
  ReviewTable,
  RouteEditorState,
  RouteRow,
  ScreenName,
  StopDraft,
  UiLanguage,
} from './types';

function makeDraftsFromRoute(
  route: RouteRow,
  places: PlaceRow[],
  options: { copy?: boolean; reverse?: boolean } = {},
): StopDraft[] {
  const { copy = false, reverse = false } = options;
  const placeMap = new Map(places.map((p) => [p.id, p]));
  const j = route.payload;
  const arr = Array.isArray(j.stops) ? j.stops : [];

  const entries: Array<{ id: string; time: string }> = [
    { id: String(j.from ?? ''), time: copy || reverse ? '' : String(j.time ?? '') },
    ...arr.map((s) =>
      typeof s === 'string'
        ? { id: s, time: '' }
        : {
            id: String(s?.place ?? ''),
            time: copy || reverse ? '' : String(s?.time ?? ''),
          },
    ),
    { id: String(j.to ?? ''), time: copy || reverse ? '' : String(j.arrive ?? '') },
  ];

  if (reverse) entries.reverse();

  return entries.map((e) => {
    const p = placeMap.get(e.id);
    const cleanTime = e.time && e.time !== 'null' ? e.time : '';
    return {
      uid: generateUuidHex().slice(0, 10),
      placeId: e.id || null,
      name: p ? placeDisplayName(p) : e.id,
      time: cleanTime,
    };
  });
}

export function App() {
  const [signedIn, setSignedIn] = useState<boolean>(() => Boolean(supabaseApi.session));
  const [lang, setLang] = useState<UiLanguage>(() => localStore.getLanguage());
  const [homeTab, setHomeTab] = useState<HomeTab>('operations');
  const [screen, setScreen] = useState<ScreenName>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [revision, setRevision] = useState<number>(() => localStore.getRevision() ?? 0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [busySync, setBusySync] = useState(false);

  // Navigation context state
  const [routeListSearch, setRouteListSearch] = useState('');
  const [routeListScrollY, setRouteListScrollY] = useState(0);
  const [selectedRoute, setSelectedRoute] = useState<RouteRow | null>(null);
  const [routeDetailBack, setRouteDetailBack] = useState<ScreenName>('route-list');
  const [routeEditor, setRouteEditor] = useState<RouteEditorState | null>(null);

  const [selectedPlace, setSelectedPlace] = useState<PlaceRow | null>(null);
  const [placeEditor, setPlaceEditor] = useState<PlaceEditorState | null>(null);

  const [reviewFilter, setReviewFilter] = useState<ReviewStatus>('pending');
  const [editingReview, setEditingReview] = useState<{ table: ReviewTable; item: ReviewItem } | null>(
    null,
  );
  const [editingOperator, setEditingOperator] = useState<BusOperator | null>(null);

  // Toast & Confirm dialog
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastSeq = useRef(1);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    message: string;
    destructive: boolean;
    onYes: () => void;
  }>({ open: false, message: '', destructive: false, onYes: () => {} });

  const tr = (en: string, hi: string, pa: string) => uiText(en, hi, pa, lang);

  const addToast = useCallback((text: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = toastSeq.current++;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const askConfirm = useCallback((message: string, onYes: () => void, destructive = false) => {
    setConfirmState({ open: true, message, destructive, onYes });
  }, []);

  const syncData = useCallback(
    async (silent = false) => {
      setBusySync(true);
      try {
        const rev = await prepareLocalData();
        setRevision(rev);
        setRefreshTick((t) => t + 1);
        if (!silent) addToast(`Synced · revision ${rev}`, 'success');
      } catch (err) {
        const cachedRev = localStore.getRevision();
        if (cachedRev !== null) setRevision(cachedRev);
        setRefreshTick((t) => t + 1);
        if (!silent) {
          addToast(err instanceof Error ? err.message : 'Sync failed.', 'error');
        }
      } finally {
        setBusySync(false);
      }
    },
    [addToast],
  );

  const handleReloadFullData = useCallback(async () => {
    setBusySync(true);
    addToast('Reloading full Master Data…', 'info');
    try {
      const rev = await reloadFullSnapshot();
      setRevision(rev);
      setRefreshTick((t) => t + 1);
      addToast(`Full data reloaded · revision ${rev}`, 'success');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Reload failed.', 'error');
    } finally {
      setBusySync(false);
    }
  }, [addToast]);

  useEffect(() => {
    if (!signedIn) return;
    void localStore.seedIfEmpty().then(() => {
      setRevision(localStore.getRevision() ?? 0);
      setRefreshTick((t) => t + 1);
      return syncData(true);
    });
  }, [signedIn, syncData]);

  function handleChangeLang(next: UiLanguage) {
    setLang(next);
    localStore.setLanguage(next);
  }

  function handleSignOut() {
    supabaseApi.signOut();
    setSignedIn(false);
    setScreen('home');
    setHomeTab('operations');
  }

  function openRouteEditor(
    oldRoute: RouteRow | null,
    options: {
      copy?: boolean;
      reverse?: boolean;
      prefill?: StopDraft[];
      service?: string;
      reviewRequest?: { table: ReviewTable; item: ReviewItem } | null;
      backTo: ScreenName;
    },
  ) {
    const places = localStore.getAllPlaces();
    if (places.length < 2) {
      addToast('Add at least two bus stops first.', 'error');
      return;
    }
    const {
      copy = false,
      reverse = false,
      prefill,
      service,
      reviewRequest = null,
      backTo,
    } = options;
    const drafts = prefill
      ? prefill
      : oldRoute
        ? makeDraftsFromRoute(oldRoute, places, { copy, reverse })
        : [newStopDraft(), newStopDraft()];
    const resolvedService =
      service !== undefined
        ? service
        : copy
          ? ''
          : reviewRequest?.item.service_name || String(oldRoute?.payload.service ?? '');
    const stableRouteId =
      oldRoute && !copy && !reverse ? oldRoute.id : `r_${generateUuidHex()}`;

    setRouteEditor({
      oldRoute,
      copy,
      reverse,
      drafts,
      service: resolvedService,
      reviewRequest,
      stableRouteId,
      backTo,
    });
    setScreen('route-editor');
  }

  function openPlaceEditor(oldPlace: PlaceRow | null, backTo: ScreenName) {
    const kind =
      oldPlace?.kind === 'stand' ||
      oldPlace?.kind === 'village' ||
      oldPlace?.kind === 'city' ||
      oldPlace?.kind === 'other'
        ? oldPlace.kind
        : 'other';
    setPlaceEditor({
      oldPlace,
      kind,
      en: oldPlace?.names.en ?? '',
      hi: oldPlace?.names.hi ?? '',
      pa: oldPlace?.names.pa ?? '',
      backTo,
    });
    setScreen('place-editor');
  }

  function handleEditReviewRoute(table: ReviewTable, item: ReviewItem) {
    const places = localStore.getAllPlaces();
    const isCorrection = table === 'correction_submissions';
    const rawStops = (isCorrection ? item.proposed_stops : item.stops) ?? [];
    const drafts: StopDraft[] = [];

    const addDraft = (pidValue: string, nameValue: string, timeValue: string) => {
      const pid = pidValue && pidValue !== 'null' ? pidValue.trim() : '';
      const name = nameValue && nameValue !== 'null' ? nameValue.trim() : '';
      const normName = normalizePlaceText(name);
      const matched =
        places.find((p) => p.id === pid) ||
        places.find((p) => {
          const candidates = [
            p.names.en ?? '',
            p.names.hi ?? '',
            p.names.pa ?? '',
            ...(Array.isArray(p.payload.aliases) ? p.payload.aliases.map(String) : []),
          ];
          return normName && candidates.some((c) => c && normalizePlaceText(c) === normName);
        });
      const display = matched ? placeDisplayName(matched) : name || pid;
      if (display && display !== 'null') {
        drafts.push({
          uid: generateUuidHex().slice(0, 10),
          placeId: matched?.id ?? null,
          name: display,
          time: timeValue && timeValue !== 'null' ? timeValue : '',
        });
      }
    };

    for (const entry of rawStops) {
      if (typeof entry === 'string') {
        addDraft(entry, entry, '');
      } else if (entry && typeof entry === 'object') {
        const pid = String(entry.place ?? entry.place_id ?? '');
        const namesObj = (entry.names ?? {}) as Record<string, string | undefined>;
        const name = String(
          entry.name || entry.place_name || namesObj.en || namesObj.hi || namesObj.pa || '',
        );
        addDraft(pid, name, String(entry.time ?? ''));
      }
    }

    const oldRoute = isCorrection
      ? localStore.getAllRoutes().find((r) => r.id === item.route_id) ?? null
      : null;

    if (drafts.length < 2 && oldRoute) {
      const fromOld = makeDraftsFromRoute(oldRoute, places);
      drafts.splice(0, drafts.length, ...fromOld);
    }

    if (drafts.length < 2) {
      const from = item.from_text || item.from_id || '';
      const to = item.to_text || item.to_id || '';
      if (drafts.length === 0 && from) {
        addDraft(item.from_id ?? '', from, item.start_time ?? '');
      }
      if (drafts.length < 2 && to) {
        addDraft(item.to_id ?? '', to, '');
      }
    }

    if (drafts.length < 2) {
      addToast('This request does not contain enough route details to open the editor.', 'error');
      return;
    }

    openRouteEditor(oldRoute, {
      prefill: drafts,
      reviewRequest: { table, item },
      backTo: 'reviews',
    });
  }

  async function publishEntityChange(
    type: 'route' | 'place',
    id: string,
    operation: 'upsert' | 'delete',
    payload: Record<string, unknown>,
  ): Promise<number> {
    const latest = await supabaseApi.publish<{ state?: { revision?: number } }>({ action: 'list' });
    const serverRevision = Number(latest.state?.revision ?? -1);
    if (!Number.isFinite(serverRevision) || serverRevision < 0) {
      throw new Error('The server did not return a valid publish revision.');
    }
    if (serverRevision !== revision) {
      throw new Error(
        `This Admin app is out of date (device revision ${revision}, server revision ${serverRevision}). Refresh the latest data before publishing.`,
      );
    }
    const res = await supabaseApi.publish<{ revision?: number }>({
      action: 'publish',
      source: 'web_admin',
      expected_revision: serverRevision,
      changes: [{ entity_type: type, entity_id: id, operation, payload }],
    });
    return Number(res.revision ?? serverRevision);
  }

  async function handleDeleteRoute(route: RouteRow) {
    askConfirm(
      'Move this route to Recycle Bin?',
      () => {
        void (async () => {
          try {
            const nextRev = await publishEntityChange('route', route.id, 'delete', route.payload);
            addToast(`Published successfully · revision ${nextRev}`, 'success');
            await syncData(true);
            setScreen('route-list');
          } catch (err) {
            addToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
          }
        })();
      },
      true,
    );
  }

  async function handleDeletePlace(place: PlaceRow) {
    askConfirm(
      'Move this stop to Recycle Bin?',
      () => {
        void (async () => {
          try {
            const nextRev = await publishEntityChange('place', place.id, 'delete', place.payload);
            addToast(`Published successfully · revision ${nextRev}`, 'success');
            await syncData(true);
            setScreen('place-list');
          } catch (err) {
            addToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
          }
        })();
      },
      true,
    );
  }

  if (!signedIn) {
    return (
      <LoginScreen
        lang={lang}
        onChangeLang={handleChangeLang}
        onSignedIn={() => setSignedIn(true)}
      />
    );
  }

  const goHomeTab = (tab: HomeTab) => {
    setHomeTab(tab);
    setScreen('home');
    setMobileMenuOpen(false);
  };

  const quickNav: Array<{ label: string; target: ScreenName }> = [
    { label: tr('Route List', 'रूट सूची', 'ਰੂਟ ਸੂਚੀ'), target: 'route-list' },
    { label: tr('Bus Stop List', 'बस स्टॉप सूची', 'ਬੱਸ ਸਟਾਪ ਸੂਚੀ'), target: 'place-list' },
    { label: tr('Recycle Bin', 'रिसायकल बिन', 'ਰੀਸਾਈਕਲ ਬਿਨ'), target: 'recycle' },
    { label: tr('Review Center', 'रिव्यू सेंटर', 'ਰੀਵਿਊ ਸੈਂਟਰ'), target: 'reviews' },
    { label: tr('Bus Directory', 'बस डायरेक्टरी', 'ਬੱਸ ਡਾਇਰੈਕਟਰੀ'), target: 'bus-directory' },
    { label: tr('History', 'हिस्ट्री', 'ਇਤਿਹਾਸ'), target: 'history' },
    { label: tr('Errors', 'त्रुटियाँ', 'ਗਲਤੀਆਂ'), target: 'errors' },
  ];

  return (
    <div className="flex min-h-screen bg-[#F5F7FA] text-[#161B22]">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#E0E6ED] bg-white lg:flex">
        <div className="flex items-center gap-3 border-b border-[#E0E6ED] px-5 py-4">
          <AdminLogo className="h-9 w-9 shrink-0" />
          <span className="truncate text-base font-bold tracking-tight text-[#161B22]">
            Bustime Admin
          </span>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto p-4">
          <div className="space-y-1">
            {(
              [
                { key: 'operations', label: 'Operations' },
                { key: 'advertisement', label: 'Advertisement' },
                { key: 'analytics', label: 'Analytics' },
              ] as const
            ).map((tab) => {
              const active = screen === 'home' && homeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => goHomeTab(tab.key)}
                  className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#245B8F] text-white'
                      : 'text-[#334155] hover:bg-[#EAF2FB] hover:text-[#245B8F]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="border-t border-[#EDF1F5] pt-4">
            <p className="mb-2 px-3 text-xs font-semibold text-[#64748B]">Quick access</p>
            <div className="space-y-0.5">
              {quickNav.map((item) => {
                const active = screen === item.target;
                return (
                  <button
                    key={item.target}
                    type="button"
                    onClick={() => setScreen(item.target)}
                    className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      active
                        ? 'bg-[#EAF2FB] font-semibold text-[#245B8F]'
                        : 'text-[#475569] hover:bg-[#F5F7FA] hover:text-[#161B22]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="space-y-3 border-t border-[#E0E6ED] p-4">
          <select
            aria-label="Language"
            value={lang}
            onChange={(e) => handleChangeLang(e.target.value as UiLanguage)}
            className="w-full rounded-xl border border-[#D4DCE6] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#334155]"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] px-3 py-2 text-xs font-semibold text-[#B42318] transition-colors hover:bg-[#FFE3DF]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{tr('Sign out', 'साइन आउट', 'ਸਾਈਨ ਆਉਟ')}</span>
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (mobile menu + clean 3-zone bar on tablet/desktop) */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[#E0E6ED] bg-white px-4 py-3 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-[#E0E6ED] p-2 text-[#334155] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-base font-bold tracking-tight text-[#161B22] whitespace-nowrap shrink-0">
              Bustime Operations
            </span>
          </div>

          <nav className="hidden items-center gap-6 md:flex">
            {(
              [
                { key: 'operations', label: 'Operations' },
                { key: 'advertisement', label: 'Advertisement' },
                { key: 'analytics', label: 'Analytics' },
              ] as const
            ).map((tab) => {
              const active = screen === 'home' && homeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => goHomeTab(tab.key)}
                  className={`border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#245B8F] text-[#245B8F]'
                      : 'border-transparent text-[#535E6E] hover:text-[#161B22]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => openRouteEditor(null, { backTo: 'home' })}
            className="rounded-xl bg-[#245B8F] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1C4673] whitespace-nowrap shrink-0"
          >
            Add Route
          </button>
        </header>

        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-[#0C2038]/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-[#E0E6ED] px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <AdminLogo className="h-8 w-8" />
                  <span className="font-bold text-[#161B22]">Bustime Admin</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="rounded-lg p-1.5 text-[#535E6E]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 space-y-5 overflow-y-auto p-4">
                <div className="space-y-1">
                  {(['operations', 'advertisement', 'analytics'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => goHomeTab(tab)}
                      className={`w-full rounded-xl px-3 py-2.5 text-left text-sm font-semibold capitalize ${
                        screen === 'home' && homeTab === tab
                          ? 'bg-[#245B8F] text-white'
                          : 'text-[#334155] hover:bg-[#F5F7FA]'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <div className="space-y-1 border-t border-[#EDF1F5] pt-4">
                  {quickNav.map((item) => (
                    <button
                      key={item.target}
                      type="button"
                      onClick={() => {
                        setScreen(item.target);
                        setMobileMenuOpen(false);
                      }}
                      className="w-full rounded-lg px-3 py-2 text-left text-sm text-[#475569] hover:bg-[#F5F7FA]"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2.5 border-t border-[#E0E6ED] p-4">
                <select
                  aria-label="Language"
                  value={lang}
                  onChange={(e) => handleChangeLang(e.target.value as UiLanguage)}
                  className="w-full rounded-xl border border-[#D4DCE6] bg-[#F8FAFC] px-3 py-2 text-xs font-medium"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] px-3 py-2 text-xs font-semibold text-[#B42318]"
                >
                  {tr('Sign out', 'साइन आउट', 'ਸਾਈਨ ਆਉਟ')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Viewport content */}
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          {screen === 'home' && homeTab === 'operations' && (
            <OperationsHome
              lang={lang}
              revision={revision}
              busySync={busySync}
              onSyncNow={() => void syncData(false)}
              onReloadFullData={() => void handleReloadFullData()}
              onNavigate={(target) => setScreen(target)}
              onAddRoute={() => openRouteEditor(null, { backTo: 'home' })}
              onAddPlace={() => openPlaceEditor(null, 'home')}
            />
          )}

          {screen === 'home' && homeTab === 'advertisement' && (
            <AdvertisementTab onConfirm={askConfirm} onToast={addToast} />
          )}

          {screen === 'home' && homeTab === 'analytics' && <AnalyticsTab />}

          {screen === 'route-list' && (
            <RouteListScreen
              lang={lang}
              searchQuery={routeListSearch}
              onSearchChange={setRouteListSearch}
              savedScrollY={routeListScrollY}
              onSaveScrollY={setRouteListScrollY}
              onBack={() => setScreen('home')}
              onSelectRoute={(r) => {
                setSelectedRoute(r);
                setRouteDetailBack('route-list');
                setScreen('route-detail');
              }}
              refreshTick={refreshTick}
            />
          )}

          {screen === 'correction-route-list' && (
            <RouteListScreen
              lang={lang}
              correctionMode
              searchQuery={routeListSearch}
              onSearchChange={setRouteListSearch}
              onBack={() => setScreen('home')}
              onSelectRoute={(r) => openRouteEditor(r, { backTo: 'correction-route-list' })}
              refreshTick={refreshTick}
            />
          )}

          {screen === 'find-route' && (
            <FindRouteScreen
              onBack={() => setScreen('home')}
              onViewRoute={(r) => {
                setSelectedRoute(r);
                setRouteDetailBack('find-route');
                setScreen('route-detail');
              }}
              onCorrectRoute={(r) => openRouteEditor(r, { backTo: 'find-route' })}
              refreshTick={refreshTick}
            />
          )}

          {screen === 'route-detail' && selectedRoute && (
            <RouteDetailScreen
              route={selectedRoute}
              onBack={() => setScreen(routeDetailBack)}
              onCorrect={(r) => openRouteEditor(r, { backTo: 'route-detail' })}
              onCopy={(r) => openRouteEditor(r, { copy: true, backTo: 'route-detail' })}
              onReturn={(r) => openRouteEditor(r, { reverse: true, backTo: 'route-detail' })}
              onDelete={(r) => void handleDeleteRoute(r)}
              refreshTick={refreshTick}
            />
          )}

          {screen === 'route-editor' && routeEditor && (
            <RouteEditorScreen
              editor={routeEditor}
              onUpdate={setRouteEditor}
              onBack={() => setScreen(routeEditor.backTo)}
              onPreview={(next) => {
                setRouteEditor(next);
                setScreen('route-preview');
              }}
              onToast={addToast}
              refreshTick={refreshTick}
            />
          )}

          {screen === 'route-preview' && routeEditor && (
            <RoutePreviewScreen
              editor={routeEditor}
              currentRevision={revision}
              onBackToEdit={() => setScreen('route-editor')}
              onPublished={async ({ revision: nextRev, fromReview, warning }) => {
                addToast(
                  `${fromReview ? 'Route published' : 'Published'} · revision ${nextRev}${warning ? ` ${warning}` : ''}`,
                  warning ? 'info' : 'success',
                );
                await syncData(true);
                if (fromReview && !warning) setScreen('reviews');
                else if (!fromReview) setScreen('home');
              }}
              onToast={addToast}
            />
          )}

          {screen === 'place-list' && (
            <PlaceListScreen
              onBack={() => setScreen('home')}
              onSelectPlace={(p) => {
                setSelectedPlace(p);
                setScreen('place-detail');
              }}
              refreshTick={refreshTick}
            />
          )}

          {screen === 'place-detail' && selectedPlace && (
            <PlaceDetailScreen
              place={selectedPlace}
              onBack={() => setScreen('place-list')}
              onEdit={(p) => openPlaceEditor(p, 'place-list')}
              onDelete={(p) => void handleDeletePlace(p)}
              refreshTick={refreshTick}
            />
          )}

          {screen === 'place-editor' && placeEditor && (
            <PlaceEditorScreen
              editor={placeEditor}
              onUpdate={setPlaceEditor}
              onBack={() => setScreen(placeEditor.backTo)}
              onPreview={(next) => {
                setPlaceEditor(next);
                setScreen('place-preview');
              }}
              onToast={addToast}
            />
          )}

          {screen === 'place-preview' && placeEditor && (
            <PlacePreviewScreen
              editor={placeEditor}
              onBackToEdit={() => setScreen('place-editor')}
              onPublish={async ({ id, payload }) => {
                try {
                  const nextRev = await publishEntityChange('place', id, 'upsert', payload);
                  addToast(`Published successfully · revision ${nextRev}`, 'success');
                  await syncData(true);
                  setScreen('place-list');
                } catch (err) {
                  addToast(err instanceof Error ? err.message : 'Publish failed.', 'error');
                }
              }}
            />
          )}

          {screen === 'recycle' && (
            <RecycleBinScreen
              currentRevision={revision}
              onBack={() => setScreen('home')}
              onAfterSync={() => syncData(true)}
              onConfirm={askConfirm}
              onToast={addToast}
            />
          )}

          {screen === 'reviews' && (
            <ReviewCenterScreen
              filter={reviewFilter}
              onFilterChange={setReviewFilter}
              onBack={() => setScreen('home')}
              onEditReviewRoute={handleEditReviewRoute}
              onEditBusRequest={(table, item) => {
                setEditingReview({ table, item });
                setScreen('review-bus-edit');
              }}
              onConfirm={askConfirm}
              onToast={addToast}
            />
          )}

          {screen === 'review-bus-edit' && editingReview && (
            <ReviewRequestEditorScreen
              table={editingReview.table}
              item={editingReview.item}
              onBack={() => setScreen('reviews')}
              onSaved={() => setScreen('reviews')}
              onToast={addToast}
            />
          )}

          {screen === 'bus-directory' && (
            <BusDirectoryScreen
              onBack={() => setScreen('home')}
              onAdd={() => {
                setEditingOperator(null);
                setScreen('bus-operator-form');
              }}
              onEdit={(op) => {
                setEditingOperator(op);
                setScreen('bus-operator-form');
              }}
              onConfirm={askConfirm}
              onToast={addToast}
            />
          )}

          {screen === 'bus-operator-form' && (
            <BusOperatorFormScreen
              existing={editingOperator}
              onBack={() => setScreen('bus-directory')}
              onSaved={() => setScreen('bus-directory')}
              onToast={addToast}
            />
          )}

          {screen === 'history' && <HistoryScreen onBack={() => setScreen('home')} />}

          {screen === 'errors' && (
            <ErrorsScreen
              onBack={() => setScreen('home')}
              onOpenRecycleBin={() => setScreen('recycle')}
              onConfirm={askConfirm}
              onToast={addToast}
            />
          )}
        </main>
      </div>

      <ConfirmDialog
        open={confirmState.open}
        message={confirmState.message}
        destructive={confirmState.destructive}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={() => {
          const fn = confirmState.onYes;
          setConfirmState((s) => ({ ...s, open: false }));
          fn();
        }}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}

export default App;
