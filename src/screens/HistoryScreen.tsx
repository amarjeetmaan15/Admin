import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  DangerButton,
  EmptyState,
  FieldLabel,
  LoadingRows,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  TextInput,
} from '../components/UiPrimitives';
import { supabaseApi } from '../lib/supabaseApi';
import {
  formatIstDate,
  historyChangedSummary,
  historyIdentity,
  historyItemLabel,
  historySourceLabel,
} from '../lib/utils';
import type { HistoryItem } from '../types';

export const HistoryScreen: React.FC<{
  onBack: () => void;
}> = ({ onBack }) => {
  const [operation, setOperation] = useState('');
  const [entityType, setEntityType] = useState('');
  const [source, setSource] = useState('');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [applied, setApplied] = useState({
    operation: '',
    entityType: '',
    source: '',
    search: '',
    fromDate: '',
    toDate: '',
  });

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [stateInfo, setStateInfo] = useState<{ revision?: number; published_at?: string } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchPage = useCallback(
    async (reset: boolean, currentItems: HistoryItem[], filters: typeof applied) => {
      setLoading(true);
      setError('');
      try {
        const req: Record<string, unknown> = { limit: 200 };
        if (!reset && currentItems.length > 0) {
          const last = currentItems[currentItems.length - 1];
          if (last.revision > 0) {
            req.before_revision = last.revision;
            req.before_entity_type = last.entity_type;
            req.before_entity_id = last.entity_id;
          }
        }
        if (filters.operation) req.filter_operation = filters.operation;
        if (filters.entityType) req.filter_entity_type = filters.entityType;
        if (filters.source) req.filter_source = filters.source;
        if (filters.search) req.filter_search = filters.search;
        if (filters.fromDate) req.filter_from = filters.fromDate;
        if (filters.toDate) req.filter_to = filters.toDate;

        const res = await supabaseApi.history<{
          items?: HistoryItem[];
          has_more?: boolean;
          state?: { revision?: number; published_at?: string };
        }>(req);

        const incoming = res.items ?? [];
        setItems((prev) => {
          const base = reset ? [] : prev;
          const seen = new Set(base.map(historyIdentity));
          const merged = [...base];
          for (const row of incoming) {
            const id = historyIdentity(row);
            if (!seen.has(id)) {
              seen.add(id);
              merged.push(row);
            }
          }
          return merged;
        });
        setHasMore(Boolean(res.has_more));
        if (res.state) setStateInfo(res.state);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load history.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void fetchPage(true, [], applied);
  }, [applied, fetchPage]);

  function handleApply(e: React.FormEvent) {
    e.preventDefault();
    setApplied({
      operation,
      entityType,
      source,
      search: search.trim(),
      fromDate: fromDate.trim(),
      toDate: toDate.trim(),
    });
  }

  function handleClear() {
    setOperation('');
    setEntityType('');
    setSource('');
    setSearch('');
    setFromDate('');
    setToDate('');
    setApplied({
      operation: '',
      entityType: '',
      source: '',
      search: '',
      fromDate: '',
      toDate: '',
    });
  }

  return (
    <div>
      <PageHeader
        title="History"
        subtitle="Permanent record of published Place and Route changes."
        onBack={onBack}
        actions={
          <SecondaryButton
            size="sm"
            onClick={() => void fetchPage(true, [], applied)}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh All</span>
          </SecondaryButton>
        }
      />

      <form
        onSubmit={handleApply}
        className="mb-5 grid grid-cols-1 gap-3 rounded-2xl border border-[#E0E6ED] bg-white p-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <div>
          <FieldLabel htmlFor="hist-op">Action</FieldLabel>
          <SelectInput id="hist-op" value={operation} onChange={(e) => setOperation(e.target.value)}>
            <option value="">All actions</option>
            <option value="upsert">Add / Update</option>
            <option value="delete">Delete</option>
          </SelectInput>
        </div>
        <div>
          <FieldLabel htmlFor="hist-type">Record type</FieldLabel>
          <SelectInput
            id="hist-type"
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
          >
            <option value="">All types</option>
            <option value="route">Route</option>
            <option value="place">Place</option>
          </SelectInput>
        </div>
        <div>
          <FieldLabel htmlFor="hist-source">Source</FieldLabel>
          <SelectInput id="hist-source" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">All sources</option>
            <option value="web_admin">Web Admin</option>
            <option value="android_app">Android App</option>
            <option value="legacy">Legacy</option>
          </SelectInput>
        </div>
        <div>
          <FieldLabel htmlFor="hist-search">Record ID</FieldLabel>
          <TextInput
            id="hist-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Route / Place ID"
          />
        </div>
        <div>
          <FieldLabel htmlFor="hist-from">From date</FieldLabel>
          <TextInput
            id="hist-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel htmlFor="hist-to">To date</FieldLabel>
          <TextInput
            id="hist-to"
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
          <PrimaryButton type="submit" size="sm">
            Apply Filters
          </PrimaryButton>
          <DangerButton type="button" size="sm" onClick={handleClear}>
            Clear Filters
          </DangerButton>
        </div>
      </form>

      <p className="mb-3 text-xs font-medium text-[#64748B] tabular-nums">
        {stateInfo
          ? `Current revision ${stateInfo.revision ?? 0} · Last published ${formatIstDate(stateInfo.published_at)}`
          : `${items.length} history records`}
      </p>

      {error ? (
        <div className="rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] p-4 text-sm text-[#B42318]">
          Could not load history: {error}
        </div>
      ) : loading && items.length === 0 ? (
        <LoadingRows count={5} />
      ) : items.length === 0 ? (
        <EmptyState title="No history records found" description="Try adjusting your filter criteria." />
      ) : (
        <div className="space-y-3">
          {items.map((row, idx) => {
            const src = historySourceLabel(row.source);
            const actor = row.admin_email || row.actor || row.admin_id;
            return (
              <div
                key={`${historyIdentity(row)}-${idx}`}
                className="rounded-2xl border border-[#DFE6EF] bg-white p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono text-xs font-semibold text-[#161B22] tabular-nums">
                    Revision #{row.revision}
                  </p>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {src} · {formatIstDate(row.created_at)}
                  </p>
                </div>
                <h3 className="mt-1.5 text-base font-bold text-[#161B22]">
                  {historyItemLabel(row)}
                </h3>
                <p className="mt-0.5 text-xs font-semibold text-[#245B8F]">
                  {row.entity_type.replace(/_/g, ' ').toUpperCase()} ·{' '}
                  {row.operation.replace(/_/g, ' ').toUpperCase()}
                </p>

                <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[#EDF1F5] pt-3 text-xs sm:grid-cols-2">
                  <div>
                    <p className="font-semibold text-[#64748B]">Record ID</p>
                    <p className="select-all font-mono text-[#161B22]">{row.entity_id || 'Not available'}</p>
                  </div>
                  {actor && (
                    <div>
                      <p className="font-semibold text-[#64748B]">Admin</p>
                      <p className="select-all text-[#161B22]">{actor}</p>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <p className="font-semibold text-[#64748B]">What changed</p>
                    <p className="select-all text-[#334155]">{historyChangedSummary(row)}</p>
                  </div>
                </div>
              </div>
            );
          })}

          {hasMore ? (
            <div className="pt-2">
              <PrimaryButton
                className="w-full"
                disabled={loading}
                onClick={() => void fetchPage(false, items, applied)}
              >
                {loading ? 'Loading older history…' : 'Load older history'}
              </PrimaryButton>
            </div>
          ) : (
            <p className="py-4 text-center text-xs text-[#64748B]">
              You’re all caught up · no older records
            </p>
          )}
        </div>
      )}
    </div>
  );
};
