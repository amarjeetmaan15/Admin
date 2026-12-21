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
  TextArea,
  TextInput,
} from '../components/UiPrimitives';
import { supabaseApi } from '../lib/supabaseApi';
import type { ReviewItem, ReviewStatus, ReviewTable } from '../types';

const TABLES: ReviewTable[] = [
  'route_submissions',
  'correction_submissions',
  'bus_operator_submissions',
  'feedback_submissions',
];

const STATUS_TABS: Array<{ key: ReviewStatus; label: string }> = [
  { key: 'pending', label: 'Pending' },
  { key: 'reviewed', label: 'Seen / Reviewed' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'deleted', label: 'Deleted' },
];

interface ReviewEntry {
  table: ReviewTable;
  item: ReviewItem;
}

export const ReviewCenterScreen: React.FC<{
  filter: ReviewStatus;
  onFilterChange: (next: ReviewStatus) => void;
  onBack: () => void;
  onEditReviewRoute: (table: ReviewTable, item: ReviewItem) => void;
  onEditBusRequest: (table: ReviewTable, item: ReviewItem) => void;
  onConfirm: (message: string, onYes: () => void, destructive?: boolean) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({
  filter,
  onFilterChange,
  onBack,
  onEditReviewRoute,
  onEditBusRequest,
  onConfirm,
  onToast,
}) => {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ReviewEntry[]>([]);
  const [failedQueues, setFailedQueues] = useState<string[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await supabaseApi.publish<Record<string, unknown>>({ action: 'review-list' });
      const failed = Array.isArray(res.failed) ? res.failed.map(String) : [];
      setFailedQueues(failed);
      const collected: ReviewEntry[] = [];
      for (const table of TABLES) {
        const arr = Array.isArray(res[table]) ? (res[table] as ReviewItem[]) : [];
        for (const item of arr) {
          collected.push({ table, item });
        }
      }
      setRows(collected);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load review queues.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(table: ReviewTable, id: string, status: ReviewStatus) {
    try {
      await supabaseApi.publish({ action: 'review-status', table, id, status });
      onToast(`Request updated to ${status}.`, 'success');
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update request.', 'error');
    }
  }

  async function approveBusRequest(item: ReviewItem) {
    try {
      const service = String(item.service_name || item.operator_name || '').trim();
      const location = String(item.location ?? '').trim();
      const phone = String(item.phone ?? '').trim();
      const types = Array.isArray(item.bus_types) && item.bus_types.length > 0
        ? item.bus_types
        : String(item.bus_type ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      if (!service || !location || !phone || types.length === 0) {
        throw new Error('Service name, bus types, operating location and phone are required.');
      }

      const payload = {
        operator_name: service,
        service_name: service,
        bus_types: types,
        location,
        phone,
        whatsapp: String(item.whatsapp ?? '').trim() || null,
        details: String(item.details ?? '').trim() || null,
        active: true,
      };
      const added = await supabaseApi.addBusOperatorIfMissing(payload);
      await supabaseApi.publish({
        action: 'review-status',
        table: 'bus_operator_submissions',
        id: item.id,
        status: 'approved',
      });
      onToast(
        added ? 'Approved and added to Bus Directory.' : 'Already in Bus Directory; request approved.',
        'success',
      );
      await load();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Approval failed.', 'error');
    }
  }

  const visible = rows.filter((entry) => (entry.item.status || 'pending') === filter);

  return (
    <div>
      <PageHeader
        title="Review Center"
        subtitle="Route requests, corrections, bus operator requests, and user feedback."
        onBack={onBack}
        actions={
          <SecondaryButton size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </SecondaryButton>
        }
      />

      {failedQueues.length > 0 && (
        <div className="mb-4 rounded-xl border border-[#F3D7A4] bg-[#FFF8EB] px-4 py-3 text-xs font-medium text-[#8A4B08]">
          Warning: some queues could not load: {failedQueues.join(', ')}
        </div>
      )}

      <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
        {STATUS_TABS.map((tab) => {
          const count = rows.filter((r) => (r.item.status || 'pending') === tab.key).length;
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onFilterChange(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                active
                  ? 'border-[#245B8F] bg-[#245B8F] text-white'
                  : 'border-[#D4DCE6] bg-white text-[#334155] hover:bg-[#F5F7FA]'
              }`}
            >
              <span>{tab.label}</span>
              <span className={active ? 'text-white/85' : 'text-[#64748B]'}>({count})</span>
            </button>
          );
        })}
      </div>

      {error ? (
        <div className="rounded-xl border border-[#F2C7C1] bg-[#FFF1EE] p-4 text-sm text-[#B42318]">
          {error}
        </div>
      ) : loading ? (
        <LoadingRows count={4} />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No requests in this section"
          description="Switch status tabs or click Refresh to check for new submissions."
        />
      ) : (
        <div className="space-y-3">
          {visible.map(({ table, item }) => {
            const isFeedback = table === 'feedback_submissions';
            const isRouteOrCorrection =
              table === 'route_submissions' || table === 'correction_submissions';
            const isBus = table === 'bus_operator_submissions';

            const heading =
              table === 'route_submissions'
                ? `${item.from_text || 'Route'} → ${item.to_text || ''}`
                : table === 'correction_submissions'
                  ? `Route correction · ${item.route_id || ''}`
                  : isBus
                    ? String(item.operator_name || item.service_name || 'Bus request')
                    : String(item.category || 'Feedback');

            const detailLines: string[] = [];
            if (table === 'route_submissions') {
              if (item.from_text || item.from_id) detailLines.push(`From: ${item.from_text || item.from_id}`);
              if (item.to_text || item.to_id) detailLines.push(`To: ${item.to_text || item.to_id}`);
              if (item.start_time) detailLines.push(`Start: ${item.start_time}`);
              if (item.service_name) detailLines.push(`Service: ${item.service_name}`);
              if (Array.isArray(item.stops) && item.stops.length > 0) {
                const stopStr = item.stops
                  .map((s) =>
                    typeof s === 'string'
                      ? s
                      : String(s.name || s.place_name || s.place || ''),
                  )
                  .filter(Boolean)
                  .join(' → ');
                if (stopStr) detailLines.push(`Stops: ${stopStr}`);
              }
              if (item.phone) detailLines.push(`Phone: ${item.phone}`);
              if (item.submission_type) detailLines.push(`Request: ${item.submission_type}`);
            } else if (table === 'correction_submissions') {
              if (item.request_type) detailLines.push(`Type: ${item.request_type}`);
              if (item.route_id) detailLines.push(`Route ID: ${item.route_id}`);
              if (item.stop_id) detailLines.push(`Stop: ${item.stop_id}`);
              if (item.missing_place_name) detailLines.push(`Missing place: ${item.missing_place_name}`);
              if (item.missing_time) detailLines.push(`Missing time: ${item.missing_time}`);
              if (item.corrected_time) detailLines.push(`Corrected time: ${item.corrected_time}`);
              if (item.notes) detailLines.push(`Notes: ${item.notes}`);
              if (item.phone) detailLines.push(`Phone: ${item.phone}`);
            } else if (isBus) {
              if (item.operator_name) detailLines.push(`Operator: ${item.operator_name}`);
              if (item.service_name) detailLines.push(`Service: ${item.service_name}`);
              if (item.bus_type) detailLines.push(`Bus type: ${item.bus_type}`);
              if (Array.isArray(item.bus_types) && item.bus_types.length > 0) {
                detailLines.push(`Bus types: ${item.bus_types.join(', ')}`);
              }
              if (item.seat_type) detailLines.push(`Seat type: ${item.seat_type}`);
              if (item.location) detailLines.push(`Location: ${item.location}`);
              if (item.from_text || item.to_text) {
                detailLines.push(`Route: ${item.from_text || ''} → ${item.to_text || ''}`);
              }
              if (item.phone) detailLines.push(`Phone: ${item.phone}`);
              if (item.whatsapp) detailLines.push(`WhatsApp: ${item.whatsapp}`);
              if (item.details) detailLines.push(`Details: ${item.details}`);
            } else {
              if (item.category) detailLines.push(`Category: ${item.category}`);
              if (item.message) detailLines.push(`Message: ${item.message}`);
              if (item.related_route) detailLines.push(`Related route: ${item.related_route}`);
              if (item.contact) detailLines.push(`Contact: ${item.contact}`);
            }

            const submitted = String(item.created_at ?? '').replace('T', ' ').slice(0, 16);

            return (
              <div
                key={`${table}-${item.id}`}
                className="rounded-2xl border border-[#E1E7EF] bg-white p-5"
              >
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <h3 className="text-base font-bold text-[#161B22]">{heading}</h3>
                  <span className="text-xs text-[#64748B] tabular-nums">
                    {submitted} · {table.replace(/_/g, ' ')}
                  </span>
                </div>

                <div className="mt-3 space-y-1 text-xs leading-relaxed text-[#334155]">
                  {detailLines.map((line, i) => (
                    <p key={i} className="whitespace-pre-wrap">
                      {line}
                    </p>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {isFeedback ? (
                    <>
                      <span className="mr-2 text-xs font-medium text-[#64748B]">
                        Read-only feedback
                      </span>
                      <PrimaryButton
                        size="sm"
                        onClick={() =>
                          void setStatus(table, item.id, filter === 'reviewed' ? 'pending' : 'reviewed')
                        }
                      >
                        {filter === 'reviewed' ? 'Mark Unseen' : 'Mark Seen'}
                      </PrimaryButton>
                    </>
                  ) : (
                    <>
                      <SecondaryButton
                        size="sm"
                        onClick={() =>
                          isBus ? onEditBusRequest(table, item) : onEditReviewRoute(table, item)
                        }
                      >
                        {isBus ? 'Review / Edit Bus Request' : 'Review / Edit Route'}
                      </SecondaryButton>

                      {(filter === 'pending' || filter === 'reviewed') && (
                        <PrimaryButton
                          size="sm"
                          onClick={() => {
                            if (isRouteOrCorrection) onEditReviewRoute(table, item);
                            else if (isBus) void approveBusRequest(item);
                            else void setStatus(table, item.id, 'approved');
                          }}
                        >
                          {isRouteOrCorrection ? 'Review & Publish' : 'Approve'}
                        </PrimaryButton>
                      )}

                      {filter === 'approved' && isBus && (
                        <PrimaryButton size="sm" onClick={() => void approveBusRequest(item)}>
                          Add to Directory
                        </PrimaryButton>
                      )}

                      {filter !== 'rejected' && filter !== 'deleted' && (
                        <DangerButton
                          size="sm"
                          onClick={() => void setStatus(table, item.id, 'rejected')}
                        >
                          Reject
                        </DangerButton>
                      )}

                      {filter === 'deleted' ? (
                        <PrimaryButton
                          size="sm"
                          onClick={() => void setStatus(table, item.id, 'pending')}
                        >
                          Restore
                        </PrimaryButton>
                      ) : filter !== 'pending' ? (
                        <SecondaryButton
                          size="sm"
                          onClick={() => void setStatus(table, item.id, 'pending')}
                        >
                          Move to Pending
                        </SecondaryButton>
                      ) : null}

                      {filter !== 'deleted' && (
                        <DangerButton
                          size="sm"
                          onClick={() =>
                            onConfirm(
                              'Move request to Deleted?',
                              () => void setStatus(table, item.id, 'deleted'),
                              true,
                            )
                          }
                        >
                          Delete
                        </DangerButton>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ReviewRequestEditorScreen: React.FC<{
  table: ReviewTable;
  item: ReviewItem;
  onBack: () => void;
  onSaved: () => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ table, item, onBack, onSaved, onToast }) => {
  const keys =
    table === 'route_submissions'
      ? ['from_text', 'to_text', 'start_time', 'service_name', 'phone', 'route_text']
      : table === 'correction_submissions'
        ? [
            'request_type',
            'route_id',
            'stop_id',
            'before_stop_id',
            'after_stop_id',
            'missing_place_name',
            'missing_time',
            'corrected_time',
            'notes',
            'phone',
            'change_summary',
          ]
        : [
            'operator_name',
            'service_name',
            'bus_type',
            'bus_types',
            'seat_type',
            'sleeper_count',
            'seater_count',
            'from_text',
            'to_text',
            'location',
            'phone',
            'whatsapp',
            'details',
          ];

  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const k of keys) {
      if (k === 'bus_types') {
        init[k] = Array.isArray(item.bus_types)
          ? item.bus_types.join(', ')
          : String(item.bus_type ?? '');
      } else {
        const raw = item[k];
        init[k] = raw === null || raw === undefined ? '' : String(raw);
      }
    }
    return init;
  });
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (
      table === 'bus_operator_submissions' &&
      (!values.operator_name?.trim() || !values.phone?.trim())
    ) {
      onToast('Operator name and mobile are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const fields: Record<string, unknown> = {};
      for (const k of keys) {
        const v = (values[k] ?? '').trim();
        if (!v) continue;
        if (k === 'bus_types') {
          fields[k] = Array.from(
            new Set(
              v
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            ),
          );
        } else {
          fields[k] = v;
        }
      }
      await supabaseApi.publish({
        action: 'review-edit',
        table,
        id: item.id,
        fields,
      });
      onToast('Request saved.', 'success');
      onSaved();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not save request.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Review / Edit Bus Request"
        subtitle="Update the submitted information, then save it to the shared review queue."
        onBack={onBack}
      />

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[#E0E6ED] bg-white p-6">
        {keys.map((key) => {
          const label = key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
          return (
            <div key={key}>
              <FieldLabel htmlFor={`rev-field-${key}`}>{label}</FieldLabel>
              {key === 'details' || key === 'notes' ? (
                <TextArea
                  id={`rev-field-${key}`}
                  rows={3}
                  value={values[key] ?? ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                />
              ) : (
                <TextInput
                  id={`rev-field-${key}`}
                  value={values[key] ?? ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
                />
              )}
            </div>
          );
        })}

        <div className="pt-2">
          <PrimaryButton type="submit" disabled={saving} className="w-full">
            {saving ? 'Saving…' : 'Save Request'}
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
};
