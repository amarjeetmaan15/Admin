import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  DangerButton,
  EmptyState,
  LoadingRows,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
} from '../components/UiPrimitives';
import { localStore } from '../lib/localStore';
import { supabaseApi } from '../lib/supabaseApi';
import { formatIstDate, placeDisplayName } from '../lib/utils';
import type { RecycleEntityItem, SyncRecycleItem } from '../types';

export const RecycleBinScreen: React.FC<{
  currentRevision: number;
  onBack: () => void;
  onAfterSync: () => Promise<void>;
  onConfirm: (message: string, onYes: () => void, destructive?: boolean) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ currentRevision, onBack, onAfterSync, onConfirm, onToast }) => {
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<RecycleEntityItem[]>([]);
  const [errorBin, setErrorBin] = useState<SyncRecycleItem[]>([]);
  const [error, setError] = useState('');

  const places = useMemo(() => localStore.getAllPlaces(), [loading]);
  const placeMap = useMemo(() => new Map(places.map((p) => [p.id, p])), [places]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [recycleRes, monitorRes] = await Promise.all([
        supabaseApi.publish<{ items?: RecycleEntityItem[] }>({ action: 'recycle-list' }),
        supabaseApi.history<{ recycle?: SyncRecycleItem[] }>({
          action: 'sync-monitor',
          status: 'all',
        }),
      ]);
      setItems(recycleRes.items ?? []);
      setErrorBin(monitorRes.recycle ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Recycle Bin.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function restoreEntity(id: number) {
    try {
      const latest = await supabaseApi.publish<{ state?: { revision?: number } }>({ action: 'list' });
      const serverRevision = Number(latest.state?.revision ?? -1);
      if (serverRevision < 0 || serverRevision !== currentRevision) {
        throw new Error('This Admin app is out of date. Refresh the latest data before restoring.');
      }
      const res = await supabaseApi.publish<{ revision?: number }>({
        action: 'recycle-restore',
        id,
        source: 'web_admin',
        expected_revision: serverRevision,
      });
      onToast(`Restored · revision ${res.revision ?? serverRevision}`, 'success');
      await onAfterSync();
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  }

  async function purgeEntity(id: number) {
    try {
      await supabaseApi.publish({ action: 'recycle-purge', id });
      onToast('Permanently deleted.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Permanent delete failed.', 'error');
    }
  }

  async function restoreError(binId: number) {
    try {
      await supabaseApi.history({
        action: 'sync-error-manage',
        manage_action: 'restore',
        bin_id: binId,
      });
      onToast('Error restored.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  }

  async function purgeError(binId: number) {
    try {
      await supabaseApi.history({
        action: 'sync-error-manage',
        manage_action: 'purge',
        bin_id: binId,
      });
      onToast('Recycled error permanently deleted.', 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Permanent delete failed.', 'error');
    }
  }

  const isEmpty = items.length === 0 && errorBin.length === 0;

  return (
    <div>
      <PageHeader
        title="Recycle Bin"
        subtitle="Restore deleted routes, bus stops, and sync errors, or remove recovery copies permanently."
        onBack={onBack}
        actions={
          <SecondaryButton size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </SecondaryButton>
        }
      />

      {error ? (
        <div className="rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] p-4 text-sm text-[#B42318]">
          {error}
        </div>
      ) : loading ? (
        <LoadingRows count={4} />
      ) : isEmpty ? (
        <EmptyState title="Recycle Bin is empty" description="Deleted routes, stops, and errors appear here." />
      ) : (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#334155]">Routes &amp; Bus Stops</h2>
            {items.length === 0 ? (
              <p className="text-sm text-[#64748B]">No route or bus-stop items in this section.</p>
            ) : (
              <div className="space-y-3">
                {items.map((x) => {
                  const p = x.payload ?? {};
                  let label = x.entity_id;
                  if (x.entity_type === 'route') {
                    const from = String(p.from ?? '');
                    const to = String(p.to ?? '');
                    label = `${placeDisplayName(placeMap.get(from), from)} → ${placeDisplayName(placeMap.get(to), to)}`;
                  } else if (x.entity_type === 'place') {
                    const nameObj = (p.name ?? {}) as Record<string, string | undefined>;
                    label = nameObj.en || nameObj.hi || nameObj.pa || x.entity_id;
                  }
                  return (
                    <div
                      key={x.id}
                      className="rounded-2xl border border-[#E1E7EF] bg-white p-4"
                    >
                      <p className="text-base font-bold text-[#161B22]">{label}</p>
                      <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                        {x.entity_type.toUpperCase()} · ID: {x.entity_id} · Deleted:{' '}
                        {(x.deleted_at ?? '').replace('T', ' ').slice(0, 16) || '—'}
                      </p>
                      <div className="mt-3.5 flex flex-wrap gap-2.5">
                        <PrimaryButton size="sm" onClick={() => void restoreEntity(x.id)}>
                          Restore
                        </PrimaryButton>
                        <DangerButton
                          size="sm"
                          onClick={() =>
                            onConfirm(
                              'Permanently delete this item? Its recovery copy will be removed permanently and this cannot be undone.',
                              () => void purgeEntity(x.id),
                              true,
                            )
                          }
                        >
                          Permanent Delete
                        </DangerButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#334155]">Sync Errors</h2>
            {errorBin.length === 0 ? (
              <p className="text-sm text-[#64748B]">No recycled sync errors.</p>
            ) : (
              <div className="space-y-3">
                {errorBin.map((item) => {
                  const snap = item.snapshot;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E1E7EF] bg-white p-4"
                    >
                      <p className="text-sm font-bold text-[#161B22]">
                        {snap?.error_code || 'Error'} · {snap?.entity_type || '—'} ·{' '}
                        {snap?.entity_id || '—'}
                      </p>
                      <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                        Status: {snap?.status || '—'} · Revision: {snap?.revision ?? '—'} · Moved:{' '}
                        {formatIstDate(item.archived_at)}
                      </p>
                      {snap?.error_message && (
                        <p className="mt-1.5 text-xs text-[#334155]">{snap.error_message}</p>
                      )}
                      <div className="mt-3.5 flex flex-wrap gap-2.5">
                        <PrimaryButton
                          size="sm"
                          onClick={() =>
                            onConfirm(
                              'Restore this error to the active error list?',
                              () => void restoreError(item.id),
                            )
                          }
                        >
                          Restore
                        </PrimaryButton>
                        <DangerButton
                          size="sm"
                          onClick={() =>
                            onConfirm(
                              'Permanently delete this recycled error? This cannot be undone.',
                              () => void purgeError(item.id),
                              true,
                            )
                          }
                        >
                          Permanent Delete
                        </DangerButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
