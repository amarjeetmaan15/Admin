import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { LoadingRows, SecondaryButton, SelectInput } from '../components/UiPrimitives';
import { supabaseApi } from '../lib/supabaseApi';
import type { AnalyticsEvent } from '../types';

export const AnalyticsTab: React.FC = () => {
  const [period, setPeriod] = useState<'1' | '7' | '30' | 'all'>('7');
  const [loading, setLoading] = useState(true);
  const [allRows, setAllRows] = useState<AnalyticsEvent[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setAllRows(await supabaseApi.analyticsEvents());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(() => {
    const now = Date.now();
    const days = period === 'all' ? 0 : Number(period);
    const cutoff = days === 0 ? 0 : now - days * 86_400_000;

    const events = allRows.filter((row) => {
      const ts = Date.parse(row.created_at);
      return Number.isFinite(ts) && ts >= cutoff;
    });

    const installs = new Set(
      allRows.filter((r) => r.event_name === 'app_install').map((r) => r.session_id).filter(Boolean),
    ).size;

    const sessions = new Set(events.map((r) => r.session_id).filter(Boolean)).size;
    const countEvent = (name: string) => events.filter((r) => r.event_name === name).length;
    const busSearches = countEvent('bus_route_search') + countEvent('bus_stand_search');
    const detailViews = countEvent('route_detail_view');
    const appOpens = countEvent('app_open');

    const byEvent = new Map<string, number>();
    const routeCounts = new Map<string, number>();
    const standCounts = new Map<string, number>();

    for (const row of events) {
      byEvent.set(row.event_name, (byEvent.get(row.event_name) ?? 0) + 1);
      if (row.event_name === 'route_detail_view') {
        const rid = String(row.properties?.route_id ?? '').trim();
        if (rid) routeCounts.set(rid, (routeCounts.get(rid) ?? 0) + 1);
      }
      if (row.event_name === 'bus_stand_search') {
        const sid = String(row.properties?.stand_id ?? '').trim();
        if (sid) standCounts.set(sid, (standCounts.get(sid) ?? 0) + 1);
      }
    }

    return {
      installs,
      sessions,
      appOpens,
      busSearches,
      detailViews,
      totalEvents: events.length,
      byEvent: Array.from(byEvent.entries()).sort((a, b) => b[1] - a[1]),
      topRoutes: Array.from(routeCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8),
      topStands: Array.from(standCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8),
    };
  }, [allRows, period]);

  const kpis = [
    { label: 'App installations', value: metrics.installs },
    { label: 'App sessions', value: metrics.sessions },
    { label: 'App opens', value: metrics.appOpens },
    { label: 'Bus searches', value: metrics.busSearches },
    { label: 'Route details viewed', value: metrics.detailViews },
    { label: 'Recorded events', value: metrics.totalEvents },
  ];

  const firstDate = allRows.length > 0 ? allRows[allRows.length - 1].created_at.slice(0, 10) : '—';
  const latestDate = allRows.length > 0 ? allRows[0].created_at.slice(0, 10) : '—';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#161B22]">Analytics &amp; Stats</h2>
          <p className="text-xs text-[#64748B]">
            Live report from recorded app events in Supabase. Select a period and refresh.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SelectInput
            aria-label="Report period"
            value={period}
            onChange={(e) => setPeriod(e.target.value as typeof period)}
            className="w-40 py-2 text-xs"
          >
            <option value="1">Today</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="all">All recorded</option>
          </SelectInput>
          <SecondaryButton size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </SecondaryButton>
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] p-4 text-sm text-[#B42318]">
          {error}
        </div>
      ) : loading ? (
        <LoadingRows count={4} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {kpis.map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-[#DCE5EF] bg-white p-4"
              >
                <p className="font-mono text-2xl font-bold text-[#245B8F] tabular-nums">
                  {kpi.value}
                </p>
                <p className="mt-1 text-xs font-medium text-[#475569]">{kpi.label}</p>
              </div>
            ))}
          </div>

          <section className="rounded-2xl border border-[#E0E6ED] bg-white p-5">
            <h3 className="mb-3 text-sm font-bold text-[#161B22]">Activity by event</h3>
            {metrics.byEvent.length === 0 ? (
              <p className="text-xs text-[#64748B]">No recorded events in this period.</p>
            ) : (
              <div className="divide-y divide-[#EDF1F5]">
                {metrics.byEvent.map(([name, count]) => (
                  <div key={name} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-medium text-[#161B22]">
                      {name.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#535E6E] tabular-nums">
                      {count} events
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-[#E0E6ED] bg-white p-5">
              <h3 className="mb-3 text-sm font-bold text-[#161B22]">Most viewed routes</h3>
              {metrics.topRoutes.length === 0 ? (
                <p className="text-xs text-[#64748B]">No route-detail events recorded.</p>
              ) : (
                <div className="divide-y divide-[#EDF1F5]">
                  {metrics.topRoutes.map(([id, count]) => (
                    <div key={id} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="truncate font-mono text-xs font-medium text-[#161B22]">
                        {id}
                      </span>
                      <span className="ml-3 font-mono text-xs font-semibold text-[#535E6E] tabular-nums shrink-0">
                        {count} views
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#E0E6ED] bg-white p-5">
              <h3 className="mb-3 text-sm font-bold text-[#161B22]">Most searched bus stands</h3>
              {metrics.topStands.length === 0 ? (
                <p className="text-xs text-[#64748B]">No bus-stand searches recorded.</p>
              ) : (
                <div className="divide-y divide-[#EDF1F5]">
                  {metrics.topStands.map(([id, count]) => (
                    <div key={id} className="flex items-center justify-between py-2.5 text-sm">
                      <span className="truncate font-mono text-xs font-medium text-[#161B22]">
                        {id}
                      </span>
                      <span className="ml-3 font-mono text-xs font-semibold text-[#535E6E] tabular-nums shrink-0">
                        {count} searches
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-[#E0E6ED] bg-white p-5 text-xs leading-relaxed text-[#475569]">
            <h3 className="mb-1 text-sm font-bold text-[#161B22]">Data coverage</h3>
            <p className="tabular-nums">
              Available records: {allRows.length} events · First recorded: {firstDate} · Latest:{' '}
              {latestDate}
            </p>
            <p className="mt-1.5 text-[#64748B]">
              Ad earnings are not included: Start.io revenue reporting/API has not been connected.
              Install counts represent recorded app_install IDs and may count reinstalls.
            </p>
          </section>
        </>
      )}
    </div>
  );
};
