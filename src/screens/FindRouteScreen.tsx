import React, { useMemo, useState } from 'react';
import { EmptyState, FieldLabel, PageHeader, PrimaryButton, SecondaryButton, TextInput } from '../components/UiPrimitives';
import { localStore } from '../lib/localStore';
import { placeDisplayName, routeStopsWithTimes, timeToMinutes } from '../lib/utils';
import type { RouteRow } from '../types';

interface FindRouteScreenProps {
  onBack: () => void;
  onViewRoute: (route: RouteRow) => void;
  onCorrectRoute: (route: RouteRow) => void;
  refreshTick: number;
}

export const FindRouteScreen: React.FC<FindRouteScreenProps> = ({
  onBack,
  onViewRoute,
  onCorrectRoute,
  refreshTick,
}) => {
  const [standQuery, setStandQuery] = useState('');
  const [fromQuery, setFromQuery] = useState('');
  const [toQuery, setToQuery] = useState('');

  const places = useMemo(() => localStore.getAllPlaces(), [refreshTick]);
  const placeMap = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);
  const allRoutes = useMemo(() => localStore.getAllRoutes(), [refreshTick]);

  const hasQuery = Boolean(standQuery.trim() || fromQuery.trim() || toQuery.trim());

  const results = useMemo(() => {
    if (!hasQuery) return [];
    const qStand = standQuery.trim().toLowerCase();
    const qFrom = fromQuery.trim().toLowerCase();
    const qTo = toQuery.trim().toLowerCase();
    const nameOf = (id: string) => placeDisplayName(placeMap.get(id), id);

    const matches = allRoutes
      .map((r) => {
        const stops = routeStopsWithTimes(r);
        const standStop = qStand
          ? stops.find(
              (s) =>
                nameOf(s.placeId).toLowerCase().includes(qStand) ||
                s.placeId.toLowerCase().includes(qStand),
            )
          : undefined;
        const fromStop = stops[0];
        const toStop = stops[stops.length - 1];

        const standOk = !qStand || Boolean(standStop);
        const fromOk =
          !qFrom || nameOf(r.fromId).toLowerCase().includes(qFrom) || r.fromId.toLowerCase().includes(qFrom);
        const toOk =
          !qTo || nameOf(r.toId).toLowerCase().includes(qTo) || r.toId.toLowerCase().includes(qTo);
        if (!standOk || !fromOk || !toOk) return null;

        const timeLines: string[] = [];
        if (standStop) {
          timeLines.push(`Bus Stand (${nameOf(standStop.placeId)}): ${standStop.time || 'Time not added'}`);
        }
        if (qFrom) {
          timeLines.push(`From (${nameOf(fromStop.placeId)}): ${fromStop.time || 'Time not added'}`);
        }
        if (qTo) {
          timeLines.push(`To (${nameOf(toStop.placeId)}): ${toStop.time || 'Time not added'}`);
        }

        const sortTime = qStand
          ? standStop?.time ?? ''
          : qFrom
            ? fromStop.time
            : qTo
              ? toStop.time
              : fromStop.time;

        return {
          route: r,
          fromName: nameOf(r.fromId),
          toName: nameOf(r.toId),
          timeSummary: timeLines.join(' · '),
          sortMinutes: timeToMinutes(sortTime),
          service: String(r.payload.service ?? '').trim(),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    matches.sort((a, b) => {
      if (a.sortMinutes === null && b.sortMinutes !== null) return 1;
      if (a.sortMinutes !== null && b.sortMinutes === null) return -1;
      if (a.sortMinutes !== null && b.sortMinutes !== null && a.sortMinutes !== b.sortMinutes) {
        return a.sortMinutes - b.sortMinutes;
      }
      return a.route.id.localeCompare(b.route.id);
    });
    return matches;
  }, [allRoutes, placeMap, standQuery, fromQuery, toQuery, hasQuery]);

  return (
    <div>
      <PageHeader
        title="Find Route"
        subtitle="Search by a bus stand or choose both From and To. Matching stop times are shown and results are sorted by time."
        onBack={onBack}
      />

      <div className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-[#E0E6ED] bg-white p-5 md:grid-cols-3">
        <div>
          <FieldLabel htmlFor="find-stand">Bus stand / stop</FieldLabel>
          <TextInput
            id="find-stand"
            value={standQuery}
            onChange={(e) => setStandQuery(e.target.value)}
            placeholder="Any stop name"
          />
        </div>
        <div>
          <FieldLabel htmlFor="find-from">From</FieldLabel>
          <TextInput
            id="find-from"
            value={fromQuery}
            onChange={(e) => setFromQuery(e.target.value)}
            placeholder="Origin stop"
          />
        </div>
        <div>
          <FieldLabel htmlFor="find-to">To</FieldLabel>
          <TextInput
            id="find-to"
            value={toQuery}
            onChange={(e) => setToQuery(e.target.value)}
            placeholder="Destination stop"
          />
        </div>
      </div>

      {!hasQuery ? (
        <EmptyState
          title="Enter a search term"
          description="Type a bus stand name, or enter From and To to find matching routes sorted by time."
        />
      ) : (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[#64748B] tabular-nums">
            {results.length} matching routes · sorted by time
          </p>

          {results.length === 0 ? (
            <EmptyState
              title="No matching route found"
              description="Try a shorter stop name or check From and To."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {results.map((item) => (
                <div
                  key={item.route.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#DFE6EF] bg-white p-4"
                >
                  <div>
                    <h3 className="text-base font-bold text-[#161B22]">
                      {item.fromName} → {item.toName}
                    </h3>
                    <div className="mt-1.5 space-y-1 text-xs text-[#475569] tabular-nums">
                      <p>Route ID: {item.route.id}</p>
                      {item.timeSummary && <p className="font-medium text-[#153456]">{item.timeSummary}</p>}
                      {item.service && <p>Bus: {item.service}</p>}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-2.5">
                    <SecondaryButton size="sm" className="flex-1" onClick={() => onViewRoute(item.route)}>
                      View Route
                    </SecondaryButton>
                    <PrimaryButton size="sm" className="flex-1" onClick={() => onCorrectRoute(item.route)}>
                      Correct Route
                    </PrimaryButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
