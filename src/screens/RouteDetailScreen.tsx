import React, { useMemo } from 'react';
import { Copy, Edit3, RotateCcw, Trash2 } from 'lucide-react';
import { DangerButton, PageHeader, PrimaryButton, SecondaryButton } from '../components/UiPrimitives';
import { localStore } from '../lib/localStore';
import { placeDisplayName, routeStopsWithTimes } from '../lib/utils';
import type { RouteRow } from '../types';

interface RouteDetailScreenProps {
  route: RouteRow;
  onBack: () => void;
  onCorrect: (route: RouteRow) => void;
  onCopy: (route: RouteRow) => void;
  onReturn: (route: RouteRow) => void;
  onDelete: (route: RouteRow) => void;
  refreshTick: number;
}

export const RouteDetailScreen: React.FC<RouteDetailScreenProps> = ({
  route,
  onBack,
  onCorrect,
  onCopy,
  onReturn,
  onDelete,
  refreshTick,
}) => {
  const places = useMemo(() => localStore.getAllPlaces(), [refreshTick]);
  const placeMap = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const fromName = placeDisplayName(placeMap.get(route.fromId), route.fromId);
  const toName = placeDisplayName(placeMap.get(route.toId), route.toId);
  const stops = routeStopsWithTimes(route);
  const service = String(route.payload.service || route.payload.routeName || '').trim();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`${fromName} → ${toName}`} onBack={onBack} />

      <div className="mb-5 rounded-2xl bg-gradient-to-r from-[#0C2038] via-[#153456] to-[#255589] p-6 text-white">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
          {fromName} → {toName}
        </h2>
        {service && <p className="mt-1.5 text-sm text-[#DCE9F8]">{service}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums">
          {route.time && <span className="font-medium text-[#FFDF9B]">Departs at {route.time}</span>}
          <span className="text-xs text-white/75">ID: {route.id}</span>
          <span className="text-xs text-white/75">{stops.length} stops</span>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-[#E6DFD4] bg-white p-5">
        <h3 className="mb-4 text-xs font-semibold text-[#64748B]">Route stop timeline</h3>
        <div className="flex flex-col">
          {stops.map((stop, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === stops.length - 1;
            const markerColor = isFirst
              ? 'bg-[#137A55]'
              : isLast
                ? 'bg-[#E05A1E]'
                : 'bg-[#255589]';
            const textColor = isFirst
              ? 'text-[#137A55]'
              : isLast
                ? 'text-[#E05A1E]'
                : 'text-[#255589]';
            const name = placeDisplayName(placeMap.get(stop.placeId), stop.placeId);
            return (
              <div key={`${stop.placeId}-${idx}`}>
                <div className="flex items-center gap-3.5 py-2">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white tabular-nums ${markerColor}`}
                  >
                    {idx + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate ${
                        isFirst || isLast ? 'text-base font-bold' : 'text-sm font-medium'
                      } ${textColor}`}
                    >
                      {name}
                    </p>
                  </div>
                  <span className={`font-mono text-sm font-medium tabular-nums shrink-0 ${textColor}`}>
                    {stop.time || '—'}
                  </span>
                </div>
                {!isLast && <div className="ml-[15px] h-4 w-[2px] bg-[#D5CBBF]" />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        <PrimaryButton className="w-full" onClick={() => onCorrect(route)}>
          <Edit3 className="h-4 w-4" />
          <span>Correct this route</span>
        </PrimaryButton>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SecondaryButton onClick={() => onCopy(route)}>
            <Copy className="h-4 w-4" />
            <span>Copy Route</span>
          </SecondaryButton>
          <SecondaryButton onClick={() => onReturn(route)}>
            <RotateCcw className="h-4 w-4" />
            <span>Return Route</span>
          </SecondaryButton>
        </div>
        <DangerButton className="w-full" onClick={() => onDelete(route)}>
          <Trash2 className="h-4 w-4" />
          <span>Delete route</span>
        </DangerButton>
      </div>
    </div>
  );
};
