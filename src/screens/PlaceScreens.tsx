import React, { useMemo, useState } from 'react';
import { ChevronRight, Edit3, Search, Trash2 } from 'lucide-react';
import {
  DangerButton,
  EmptyState,
  FieldLabel,
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  TextInput,
} from '../components/UiPrimitives';
import { localStore } from '../lib/localStore';
import { generateUuidHex, placeDisplayName, slugifyPlaceId } from '../lib/utils';
import type { PlaceEditorState, PlaceRow } from '../types';

const KIND_LABELS: Record<'stand' | 'village' | 'city' | 'other', string> = {
  stand: 'Bus Stand',
  village: 'Village',
  city: 'City',
  other: 'Other Place',
};

export const PlaceListScreen: React.FC<{
  onBack: () => void;
  onSelectPlace: (place: PlaceRow) => void;
  refreshTick: number;
}> = ({ onBack, onSelectPlace, refreshTick }) => {
  const [query, setQuery] = useState('');
  const allPlaces = useMemo(() => localStore.getAllPlaces(), [refreshTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allPlaces;
    return allPlaces.filter((p) => {
      const hay = `${p.id} ${JSON.stringify(p.names)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [allPlaces, query]);

  return (
    <div>
      <PageHeader
        title="Bus Stop List"
        subtitle="Browse, search, edit, or delete bus stops in the master dataset."
        onBack={onBack}
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
          <TextInput
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search stops by EN, HI, PA name or ID"
            className="pl-10"
            aria-label="Search stops"
          />
        </div>
        <p className="text-xs font-semibold text-[#64748B] tabular-nums">{filtered.length} bus stops</p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No matching bus stops" description="Try a shorter search query." />
      ) : (
        <div className="divide-y divide-[#E6ECF2] overflow-hidden rounded-2xl border border-[#E0E6ED] bg-white">
          {filtered.map((p) => {
            const meta = [p.names.hi, p.names.pa, `ID: ${p.id}`].filter(Boolean).join(' · ');
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPlace(p)}
                className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors hover:bg-[#F8FAFC]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#161B22]">{placeDisplayName(p)}</p>
                  <p className="mt-0.5 truncate text-xs text-[#64748B]">{meta}</p>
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

export const PlaceDetailScreen: React.FC<{
  place: PlaceRow;
  onBack: () => void;
  onEdit: (place: PlaceRow) => void;
  onDelete: (place: PlaceRow) => void;
  refreshTick: number;
}> = ({ place, onBack, onEdit, onDelete, refreshTick }) => {
  const blockingRoutes = useMemo(() => {
    const routes = localStore.getAllRoutes();
    return routes.filter((r) => {
      if (r.fromId === place.id || r.toId === place.id) return true;
      if (Array.isArray(r.payload.stops)) {
        return r.payload.stops.some((s) =>
          typeof s === 'string' ? s === place.id : s?.place === place.id,
        );
      }
      return false;
    });
  }, [place.id, refreshTick]);

  const kindLabel =
    place.kind === 'stand' || place.kind === 'village' || place.kind === 'city' || place.kind === 'other'
      ? KIND_LABELS[place.kind]
      : place.kind;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={placeDisplayName(place)} subtitle="Bus stop details" onBack={onBack} />

      <div className="mb-6 divide-y divide-[#EDF1F5] rounded-2xl border border-[#E0E6ED] bg-white px-5">
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">Type</p>
          <p className="mt-0.5 text-sm font-medium text-[#161B22]">{kindLabel}</p>
        </div>
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">English</p>
          <p className="mt-0.5 text-sm font-medium text-[#161B22]">{place.names.en || '—'}</p>
        </div>
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">Hindi</p>
          <p className="mt-0.5 text-sm font-medium text-[#161B22]">{place.names.hi || '—'}</p>
        </div>
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">Punjabi</p>
          <p className="mt-0.5 text-sm font-medium text-[#161B22]">{place.names.pa || '—'}</p>
        </div>
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">Place ID</p>
          <p className="mt-0.5 select-all font-mono text-xs text-[#334155]">{place.id}</p>
        </div>
      </div>

      {blockingRoutes.length > 0 && (
        <div className="mb-5 rounded-xl border border-[#F3D7A4] bg-[#FFF8EB] p-4 text-xs text-[#8A4B08]">
          <p className="font-semibold">
            Referenced by {blockingRoutes.length} route{blockingRoutes.length === 1 ? '' : 's'} — cannot be deleted:
          </p>
          <p className="mt-1 font-mono">{blockingRoutes.map((r) => r.id).join(', ')}</p>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <PrimaryButton className="flex-1" onClick={() => onEdit(place)}>
          <Edit3 className="h-4 w-4" />
          <span>Correction / Edit Stop</span>
        </PrimaryButton>
        <DangerButton
          className="flex-1"
          onClick={() => onDelete(place)}
          disabled={blockingRoutes.length > 0}
        >
          <Trash2 className="h-4 w-4" />
          <span>Delete this stop</span>
        </DangerButton>
      </div>
    </div>
  );
};

export const PlaceEditorScreen: React.FC<{
  editor: PlaceEditorState;
  onUpdate: (next: PlaceEditorState) => void;
  onBack: () => void;
  onPreview: (next: PlaceEditorState) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
}> = ({ editor, onUpdate, onBack, onPreview, onToast }) => {
  function handlePreview(e: React.FormEvent) {
    e.preventDefault();
    if (!editor.en.trim() && !editor.hi.trim() && !editor.pa.trim()) {
      onToast('Enter at least one name.', 'error');
      return;
    }
    onPreview(editor);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={editor.oldPlace ? 'Correction Bus Stop' : 'Add Bus Stop'}
        subtitle="Provide English, Hindi, or Punjabi names. On correction, blank translations preserve existing saved values."
        onBack={onBack}
      />

      <form onSubmit={handlePreview} className="space-y-4 rounded-2xl border border-[#E0E6ED] bg-white p-6">
        <div>
          <FieldLabel htmlFor="place-kind">Select place type</FieldLabel>
          <SelectInput
            id="place-kind"
            value={editor.kind}
            onChange={(e) =>
              onUpdate({ ...editor, kind: e.target.value as PlaceEditorState['kind'] })
            }
          >
            <option value="stand">Bus Stand</option>
            <option value="village">Village</option>
            <option value="city">City</option>
            <option value="other">Other Place</option>
          </SelectInput>
        </div>
        <div>
          <FieldLabel htmlFor="place-en">English</FieldLabel>
          <TextInput
            id="place-en"
            value={editor.en}
            onChange={(e) => onUpdate({ ...editor, en: e.target.value })}
            placeholder="English name"
          />
        </div>
        <div>
          <FieldLabel htmlFor="place-hi">Hindi</FieldLabel>
          <TextInput
            id="place-hi"
            value={editor.hi}
            onChange={(e) => onUpdate({ ...editor, hi: e.target.value })}
            placeholder="हिन्दी नाम"
          />
        </div>
        <div>
          <FieldLabel htmlFor="place-pa">Punjabi</FieldLabel>
          <TextInput
            id="place-pa"
            value={editor.pa}
            onChange={(e) => onUpdate({ ...editor, pa: e.target.value })}
            placeholder="ਪੰਜਾਬੀ ਨਾਮ"
          />
        </div>
        <div className="pt-2">
          <PrimaryButton type="submit" className="w-full">
            Preview
          </PrimaryButton>
        </div>
      </form>
    </div>
  );
};

export const PlacePreviewScreen: React.FC<{
  editor: PlaceEditorState;
  onBackToEdit: () => void;
  onPublish: (payload: { id: string; payload: Record<string, unknown> }) => Promise<void>;
}> = ({ editor, onBackToEdit, onPublish }) => {
  const [busy, setBusy] = useState(false);

  async function handleConfirmPublish() {
    setBusy(true);
    try {
      const source = editor.en.trim() || editor.hi.trim() || editor.pa.trim();
      const id =
        editor.oldPlace?.id || `${slugifyPlaceId(source)}_${generateUuidHex().slice(0, 8)}`;
      const existingNames = editor.oldPlace?.payload.name ?? {};
      const nextNames: Record<string, string> = {};
      Object.entries(existingNames).forEach(([k, v]) => {
        if (typeof v === 'string') nextNames[k] = v;
      });
      if (editor.en.trim()) nextNames.en = editor.en.trim();
      if (editor.hi.trim()) nextNames.hi = editor.hi.trim();
      if (editor.pa.trim()) nextNames.pa = editor.pa.trim();

      const payload = {
        ...(editor.oldPlace?.payload ?? {}),
        id,
        kind: editor.kind,
        name: nextNames,
      };
      await onPublish({ id, payload });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Bus Stop Preview" onBack={onBackToEdit} backLabel="Back to Edit" />

      <div className="mb-6 divide-y divide-[#EDF1F5] rounded-2xl border border-[#E0E6ED] bg-white px-5">
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">Place type</p>
          <p className="mt-0.5 text-sm font-semibold text-[#245B8F]">{KIND_LABELS[editor.kind]}</p>
        </div>
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">English</p>
          <p className="mt-0.5 text-base font-bold text-[#161B22]">{editor.en.trim() || '—'}</p>
        </div>
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">Hindi</p>
          <p className="mt-0.5 text-sm font-medium text-[#161B22]">{editor.hi.trim() || '—'}</p>
        </div>
        <div className="py-3.5">
          <p className="text-xs font-semibold text-[#64748B]">Punjabi</p>
          <p className="mt-0.5 text-sm font-medium text-[#161B22]">{editor.pa.trim() || '—'}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <SecondaryButton className="flex-1" onClick={onBackToEdit} disabled={busy}>
          Back to Edit
        </SecondaryButton>
        <PrimaryButton className="flex-1" onClick={handleConfirmPublish} disabled={busy}>
          {busy ? 'Publishing…' : 'Publish'}
        </PrimaryButton>
      </div>
    </div>
  );
};
