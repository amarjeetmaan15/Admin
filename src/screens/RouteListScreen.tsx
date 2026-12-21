import React, { useEffect, useMemo, useRef } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { EmptyState, PageHeader, TextInput } from '../components/UiPrimitives';
import { uiText } from '../lib/i18n';
import { localStore } from '../lib/localStore';
import { placeDisplayName } from '../lib/utils';
import type { RouteRow, UiLanguage } from '../types';

interface RouteListScreenProps {
  lang: UiLanguage;
  correctionMode?: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  savedScrollY?: number;
  onSaveScrollY?: (y: number) => void;
  onBack: () => void;
  onSelectRoute: (route: RouteRow) => void;
  refreshTick: number;
}

export const RouteListScreen: React.FC<RouteListScreenProps> = ({
  lang,
  correctionMode = false,
  searchQuery,
  onSearchChange,
  savedScrollY = 0,
  onSaveScrollY,
  onBack,
  onSelectRoute,
  refreshTick,
}) => {
  const tr = (en: string, hi: string, pa: string) => uiText(en, hi, pa, lang);
  const restoredRef = useRef(false);

  const places = useMemo(() => localStore.getAllPlaces(), [refreshTick]);
  const placeMap = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  const allRoutes = useMemo(() => localStore.getAllRoutes(), [refreshTick]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim();
    const numericQuery = query.replace(/^[Rr]/, '');
    const numberOnly = numericQuery.length > 0 && /^\d+$/.test(numericQuery);

    return allRoutes
      .map((r, index) => {
        const routeNumber = index + 1;
        if (!query) return { routeNumber, route: r };
        if (numberOnly) {
          return Number(numericQuery) === routeNumber ? { routeNumber, route: r } : null;
        }
        const q = query.toLowerCase();
        const names: string[] = [
          r.id,
          r.fromId,
          r.toId,
          placeDisplayName(placeMap.get(r.fromId), r.fromId),
          placeDisplayName(placeMap.get(r.toId), r.toId),
          String(r.payload.service ?? ''),
        ];
        if (Array.isArray(r.payload.stops)) {
          for (const s of r.payload.stops) {
            const id = typeof s === 'string' ? s : String(s?.place ?? '');
            names.push(id);
            const p = placeMap.get(id);
            if (p) names.push(placeDisplayName(p));
          }
        }
        return names.some((n) => n.toLowerCase().includes(q)) ? { routeNumber, route: r } : null;
      })
      .filter((x): x is { routeNumber: number; route: RouteRow } => x !== null);
  }, [allRoutes, placeMap, searchQuery]);

  useEffect(() => {
    if (!restoredRef.current && savedScrollY > 0) {
      restoredRef.current = true;
      requestAnimationFrame(() => window.scrollTo(0, savedScrollY));
    }
  }, [savedScrollY]);

  return (
    <div>
      <PageHeader
        title={correctionMode ? tr('Correction Route', 'रूट सुधारें', 'ਰੂਟ ਸੋਧੋ') : tr('Route List', 'रूट सूची', 'ਰੂਟ ਸੂਚੀ')}
        subtitle={
          correctionMode
            ? 'Select a route to edit stops, times, or service name.'
            : 'Browse and search all published routes cached on this device.'
        }
        onBack={onBack}
        backLabel={tr('Back', 'वापस', 'ਵਾਪਸ')}
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <TextInput
            value={searchQuery}
            onChange={(e) => {
              onSaveScrollY?.(0);
              onSearchChange(e.target.value);
            }}
            placeholder="Search by R-number, stop name, service, or ID"
            className="pl-10"
            aria-label="Search routes"
          />
        </div>
        <p className="text-xs font-semibold text-[#64748B] tabular-nums">
          {filtered.length} routes
        </p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching routes"
          description="Try a different route number, bus stop name, or clear your search filter."
        />
      ) : (
        <div className="divide-y divide-[#E6ECF2] overflow-hidden rounded-2xl border border-[#E0E6ED] bg-white">
          {filtered.map(({ routeNumber, route }) => {
            const fromName = placeDisplayName(placeMap.get(route.fromId), route.fromId);
            const toName = placeDisplayName(placeMap.get(route.toId), route.toId);
            const service = String(route.payload.service ?? '').trim();
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => {
                  onSaveScrollY?.(window.scrollY);
                  onSelectRoute(route);
                }}
                className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-[#F8FAFC] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#245B8F]"
              >
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-xs font-semibold text-[#245B8F] tabular-nums shrink-0">
                      R{routeNumber}
                    </span>
                    <span className="truncate text-sm font-semibold text-[#161B22]">
                      {fromName} → {toName}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#64748B] tabular-nums">
                    {route.time ? `Departs ${route.time}` : 'No departure time'}
                    {service ? ` · ${service}` : ''}
                    {` · ${route.id}`}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8]" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
