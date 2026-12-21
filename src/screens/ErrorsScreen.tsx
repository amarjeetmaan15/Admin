import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  DangerButton,
  EmptyState,
  LoadingRows,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
} from '../components/UiPrimitives';
import { supabaseApi } from '../lib/supabaseApi';
import { formatIstDate } from '../lib/utils';
import type { SyncDevice, SyncErrorRecord, SyncRecycleItem } from '../types';

export const ErrorsScreen: React.FC<{
  onBack: () => void;
  onOpenRecycleBin: () => void;
  onConfirm: (message: string, onYes: () => void, destructive?: boolean) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ onBack, onOpenRecycleBin, onConfirm, onToast }) => {
  const [statusFilter, setStatusFilter] = useState<'pending' | 'all' | 'resolved' | 'superseded'>(
    'pending',
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [devices, setDevices] = useState<SyncDevice[]>([]);
  const [errors, setErrors] = useState<SyncErrorRecord[]>([]);
  const [recycle, setRecycle] = useState<SyncRecycleItem[]>([]);
  const [serverRevision, setServerRevision] = useState(0);

  const load = useCallback(async (status: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await supabaseApi.history<{
        devices?: SyncDevice[];
        errors?: SyncErrorRecord[];
        recycle?: SyncRecycleItem[];
        state?: { revision?: number };
      }>({ action: 'sync-monitor', status });
      setDevices(res.devices ?? []);
      setErrors(res.errors ?? []);
      setRecycle(res.recycle ?? []);
      setServerRevision(Number(res.state?.revision ?? 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(statusFilter);
  }, [load, statusFilter]);

  async function retryError(e: SyncErrorRecord) {
    try {
      await supabaseApi.history({
        action: 'sync-retry',
        device_id: e.device_id,
        revision: e.revision,
        entity_type: e.entity_type,
        entity_id: e.entity_id,
      });
      onToast('Retry scheduled.', 'success');
      await load(statusFilter);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Retry failed.', 'error');
    }
  }

  async function manageError(payload: Record<string, unknown>, message: string) {
    try {
      await supabaseApi.history({ action: 'sync-error-manage', ...payload });
      onToast(message, 'success');
      await load(statusFilter);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  }

  const pendingCount = errors.filter((e) => e.status === 'pending').length;
  const failedDeviceCount = devices.filter((d) => Boolean(d.last_error?.trim())).length;

  return (
    <div>
      <PageHeader
        title="Errors"
        subtitle="Device sync health and failed changes are shown here only. History contains published changes only."
        onBack={onBack}
        actions={
          <div className="flex items-center gap-2">
            <SelectInput
              aria-label="Error status filter"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'pending' | 'all' | 'resolved' | 'superseded')
              }
              className="w-40 py-2 text-xs"
            >
              <option value="pending">Pending errors</option>
              <option value="all">All errors</option>
              <option value="resolved">Resolved</option>
              <option value="superseded">Superseded</option>
            </SelectInput>
            <SecondaryButton size="sm" onClick={() => void load(statusFilter)} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </SecondaryButton>
          </div>
        }
      />

      {error ? (
        <div className="rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] p-4 text-sm text-[#B42318]">
          Could not load Sync Monitoring: {error}
        </div>
      ) : loading ? (
        <LoadingRows count={4} />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[#334155] tabular-nums">
            <span>Devices: {devices.length}</span>
            <span className="text-[#CBD5E1]">·</span>
            <span>Pending errors: {pendingCount}</span>
            <span className="text-[#CBD5E1]">·</span>
            <span>Devices with errors: {failedDeviceCount}</span>
            <span className="text-[#CBD5E1]">·</span>
            <span>Server revision: {serverRevision}</span>
          </div>

          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-[#161B22]">Devices</h2>
            {devices.length === 0 ? (
              <p className="text-xs text-[#64748B]">No device sync reports received yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {devices.map((d, idx) => (
                  <div
                    key={`${d.device_id ?? idx}`}
                    className="rounded-xl border border-[#E1E7EF] bg-white p-3.5 text-xs"
                  >
                    <p className="font-mono font-semibold text-[#161B22]">
                      Device: {d.device_id || '—'}
                    </p>
                    <p className="mt-1 text-[#475569] tabular-nums">
                      App: {d.app_version || '—'} · Last sync revision:{' '}
                      {d.last_success_revision ?? 0}
                    </p>
                    <p className="mt-0.5 text-[#64748B]">
                      Last seen: {formatIstDate(d.last_seen_at)} · Error: {d.last_error || '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#161B22]">Failed change records</h2>
              <div className="flex items-center gap-2">
                <PrimaryButton
                  size="sm"
                  disabled={errors.length === 0}
                  onClick={() =>
                    onConfirm(
                      'Move all errors in this section to the Errors Recycle Bin?',
                      () =>
                        void manageError(
                          { manage_action: 'clear-all', status: statusFilter },
                          'Errors moved to Recycle Bin.',
                        ),
                    )
                  }
                >
                  Clear All Errors
                </PrimaryButton>
                <DangerButton
                  size="sm"
                  disabled={errors.length === 0}
                  onClick={() =>
                    onConfirm(
                      'Permanently delete all active sync errors and all recycled sync errors? This cannot be undone.',
                      () =>
                        void manageError(
                          { manage_action: 'delete-all', status: statusFilter },
                          'Errors permanently deleted.',
                        ),
                      true,
                    )
                  }
                >
                  Delete All Errors
                </DangerButton>
              </div>
            </div>

            {errors.length === 0 ? (
              <EmptyState title="No matching sync errors" description="All devices are reporting cleanly for this status." />
            ) : (
              <div className="space-y-2.5">
                {errors.map((e, idx) => (
                  <div
                    key={`${e.device_id}-${e.revision}-${e.entity_id}-${idx}`}
                    className="rounded-xl border border-[#F3D7A4] bg-[#FFF7ED] p-4 text-xs"
                  >
                    <p className="font-bold text-[#9A3412] tabular-nums">
                      {e.status.toUpperCase()} · Revision {e.revision}
                    </p>
                    <p className="mt-1 text-[#334155]">
                      Device: {e.device_id} · {e.entity_type} · {e.entity_id}
                    </p>
                    <p className="mt-1 font-medium text-[#161B22]">
                      {e.error_code}: {e.error_message}
                    </p>
                    <p className="mt-1 text-[#64748B] tabular-nums">
                      Attempts: {e.attempts ?? 0} · Next retry: {formatIstDate(e.next_retry_at)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {e.status === 'pending' && (
                        <PrimaryButton size="sm" onClick={() => void retryError(e)}>
                          Retry now
                        </PrimaryButton>
                      )}
                      <SecondaryButton
                        size="sm"
                        onClick={() =>
                          onConfirm(
                            'Move this error to the Errors Recycle Bin?',
                            () =>
                              void manageError(
                                {
                                  manage_action: 'clear',
                                  device_id: e.device_id,
                                  revision: e.revision,
                                  entity_type: e.entity_type,
                                  entity_id: e.entity_id,
                                },
                                'Error moved to Recycle Bin.',
                              ),
                          )
                        }
                      >
                        Clear
                      </SecondaryButton>
                      <DangerButton
                        size="sm"
                        onClick={() =>
                          onConfirm(
                            'Permanently delete this error? This cannot be undone.',
                            () =>
                              void manageError(
                                {
                                  manage_action: 'delete',
                                  device_id: e.device_id,
                                  revision: e.revision,
                                  entity_type: e.entity_type,
                                  entity_id: e.entity_id,
                                },
                                'Error permanently deleted.',
                              ),
                            true,
                          )
                        }
                      >
                        Delete
                      </DangerButton>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E0E6ED] bg-white px-4 py-3">
            <span className="text-xs font-semibold text-[#334155] tabular-nums">
              Errors Recycle Bin · {recycle.length}
            </span>
            {recycle.length > 0 && (
              <SecondaryButton size="sm" onClick={onOpenRecycleBin}>
                Open Errors Recycle Bin
              </SecondaryButton>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
