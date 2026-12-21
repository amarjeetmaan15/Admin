import React, { useState } from 'react';
import { Check, ChevronLeft } from 'lucide-react';
import { PageHeader, PrimaryButton, SecondaryButton } from '../components/UiPrimitives';
import { localStore } from '../lib/localStore';
import { supabaseApi } from '../lib/supabaseApi';
import {
  detectScriptLanguage,
  generateUuidHex,
  normalizePlaceText,
  resolvePlaceByName,
  slugifyPlaceId,
  TIME_REGEX,
} from '../lib/utils';
import type { PlacePayload, PlaceRow, RouteEditorState } from '../types';

interface RoutePreviewScreenProps {
  editor: RouteEditorState;
  currentRevision: number;
  onBackToEdit: () => void;
  onPublished: (result: { revision: number; fromReview: boolean; warning?: string }) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export const RoutePreviewScreen: React.FC<RoutePreviewScreenProps> = ({
  editor,
  currentRevision,
  onBackToEdit,
  onPublished,
  onToast,
}) => {
  const [publishing, setPublishing] = useState(false);

  const first = editor.drafts[0];
  const last = editor.drafts[editor.drafts.length - 1];

  async function handlePublish() {
    if (publishing) return;
    setPublishing(true);
    try {
      const places = localStore.getAllPlaces();
      if (editor.drafts.length < 2) throw new Error('At least two stops are required.');
      if (editor.drafts.some((d) => !d.name.trim())) throw new Error('Enter a name for every stop.');

      const createdPlaces = new Map<string, PlacePayload>();
      const resolved: PlaceRow[] = [];

      for (const d of editor.drafts) {
        const stopName = d.name.trim();
        let place =
          resolvePlaceByName(stopName, places) ||
          (d.placeId ? places.find((p) => p.id === d.placeId) : undefined);

        if (!place) {
          const normalized = normalizePlaceText(stopName);
          const duplicate = resolved.find((p) =>
            [p.names.en, p.names.hi, p.names.pa, p.id].some(
              (n) => n && normalizePlaceText(n) === normalized,
            ),
          );
          if (duplicate) {
            place = duplicate;
          } else {
            const id =
              d.placeId ||
              `place_${slugifyPlaceId(stopName)}_${generateUuidHex().slice(0, 8)}`;
            const langKey = detectScriptLanguage(stopName);
            const names = { [langKey]: stopName };
            const payload: PlacePayload = { id, kind: 'place', name: names, aliases: [] };
            createdPlaces.set(id, payload);
            place = { id, kind: 'place', names, city: null, district: null, payload };
          }
        }
        resolved.push(place);
      }

      const ids = resolved.map((p) => p.id);
      if (new Set(ids).size < 2) {
        throw new Error('A route must contain at least two different bus stops.');
      }
      if (!editor.drafts.some((d) => TIME_REGEX.test(d.time.trim()))) {
        throw new Error('At least one valid time is required.');
      }

      const payload = {
        ...(editor.oldRoute?.payload ?? {}),
        id: editor.stableRouteId,
        from: ids[0],
        to: ids[ids.length - 1],
        time: TIME_REGEX.test(editor.drafts[0].time.trim()) ? editor.drafts[0].time.trim() : null,
        arrive: TIME_REGEX.test(editor.drafts[editor.drafts.length - 1].time.trim())
          ? editor.drafts[editor.drafts.length - 1].time.trim()
          : null,
        service: editor.service.trim(),
        stops: resolved.slice(1, -1).map((p, idx) => {
          const t = editor.drafts[idx + 1].time.trim();
          return { place: p.id, time: TIME_REGEX.test(t) ? t : null };
        }),
      };

      const latest = await supabaseApi.publish<{ state?: { revision?: number } }>({ action: 'list' });
      const serverRevision = Number(latest.state?.revision ?? -1);
      if (!Number.isFinite(serverRevision) || serverRevision < 0) {
        throw new Error('The server did not return a valid publish revision.');
      }
      if (serverRevision !== currentRevision) {
        throw new Error(
          `This Admin app is out of date (device revision ${currentRevision}, server revision ${serverRevision}). Refresh the latest data before publishing. Your current edits have not been published.`,
        );
      }

      const changes: Array<Record<string, unknown>> = [];
      createdPlaces.forEach((placePayload, id) => {
        changes.push({
          entity_type: 'place',
          entity_id: id,
          operation: 'upsert',
          payload: placePayload,
        });
      });
      changes.push({
        entity_type: 'route',
        entity_id: editor.stableRouteId,
        operation: 'upsert',
        payload,
      });

      const res = await supabaseApi.publish<{ revision?: number }>({
        action: 'publish',
        source: 'web_admin',
        expected_revision: serverRevision,
        changes,
      });

      let warning: string | undefined;
      if (editor.reviewRequest) {
        try {
          await supabaseApi.publish({
            action: 'review-status',
            table: editor.reviewRequest.table,
            id: editor.reviewRequest.item.id,
            status: 'approved',
          });
        } catch {
          warning =
            'Route is published, but request approval failed. Reopen Review Center; do not publish the route again.';
        }
      }

      onPublished({
        revision: Number(res.revision ?? serverRevision),
        fromReview: Boolean(editor.reviewRequest),
        warning,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setPublishing(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Route Preview"
        subtitle="Preview the complete passenger-facing route before publishing."
        onBack={onBackToEdit}
        backLabel="Back to Edit"
      />

      <div className="mb-5 rounded-2xl bg-gradient-to-r from-[#0C2038] via-[#153456] to-[#255589] p-6 text-white">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
          {first?.name} → {last?.name}
        </h2>
        {editor.service.trim() && <p className="mt-1.5 text-sm text-[#DCE9F8]">{editor.service.trim()}</p>}
        <p className="mt-2 text-xs text-white/75 tabular-nums">
          ID: {editor.stableRouteId} · {editor.drafts.length} stops
        </p>
      </div>

      <div className="mb-6 rounded-2xl border border-[#E6DFD4] bg-white p-5">
        <div className="flex flex-col">
          {editor.drafts.map((d, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === editor.drafts.length - 1;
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
            return (
              <div key={d.uid}>
                <div className="flex items-center gap-3.5 py-2">
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white tabular-nums ${markerColor}`}
                  >
                    {idx + 1}
                  </div>
                  <p
                    className={`min-w-0 flex-1 truncate ${
                      isFirst || isLast ? 'text-base font-bold' : 'text-sm font-medium'
                    } ${textColor}`}
                  >
                    {d.name}
                  </p>
                  <span className={`font-mono text-sm font-medium tabular-nums shrink-0 ${textColor}`}>
                    {d.time || '—'}
                  </span>
                </div>
                {!isLast && <div className="ml-[15px] h-4 w-[2px] bg-[#D5CBBF]" />}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <SecondaryButton className="flex-1" onClick={onBackToEdit} disabled={publishing}>
          <ChevronLeft className="h-4 w-4" />
          <span>Back to Edit</span>
        </SecondaryButton>
        <PrimaryButton className="flex-1" onClick={handlePublish} disabled={publishing}>
          <Check className="h-4 w-4" />
          <span>{publishing ? 'Publishing…' : 'Publish Route'}</span>
        </PrimaryButton>
      </div>
    </div>
  );
};
