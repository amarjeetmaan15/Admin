import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Clock, MoreVertical, Plus, Trash2 } from 'lucide-react';
import { FieldLabel, PageHeader, PrimaryButton, SecondaryButton, TextInput } from '../components/UiPrimitives';
import { localStore } from '../lib/localStore';
import { newStopDraft, placeDisplayName, TIME_REGEX } from '../lib/utils';
import type { PlaceRow, RouteEditorState, StopDraft } from '../types';

interface RouteEditorScreenProps {
  editor: RouteEditorState;
  onUpdate: (next: RouteEditorState) => void;
  onBack: () => void;
  onPreview: (next: RouteEditorState) => void;
  onToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  refreshTick: number;
}

export const RouteEditorScreen: React.FC<RouteEditorScreenProps> = ({
  editor,
  onUpdate,
  onBack,
  onPreview,
  onToast,
  refreshTick,
}) => {
  const [openMenuUid, setOpenMenuUid] = useState<string | null>(null);
  const [focusedUid, setFocusedUid] = useState<string | null>(null);

  const places = useMemo(() => localStore.getAllPlaces(), [refreshTick]);
  const isEditing = Boolean(editor.oldRoute && !editor.copy && !editor.reverse);

  function setDrafts(drafts: StopDraft[]) {
    onUpdate({ ...editor, drafts });
  }

  function handleNameChange(uid: string, value: string) {
    setDrafts(
      editor.drafts.map((d) =>
        d.uid === uid ? { ...d, name: value, placeId: d.name === value ? d.placeId : null } : d,
      ),
    );
  }

  function handleSelectPlace(uid: string, place: PlaceRow) {
    setDrafts(
      editor.drafts.map((d) =>
        d.uid === uid ? { ...d, placeId: place.id, name: placeDisplayName(place) } : d,
      ),
    );
    setFocusedUid(null);
  }

  function handleTimeChange(uid: string, value: string) {
    setDrafts(editor.drafts.map((d) => (d.uid === uid ? { ...d, time: value } : d)));
  }

  function moveDraft(idx: number, direction: -1 | 1) {
    const target = idx + direction;
    if (target < 0 || target >= editor.drafts.length) return;
    const copy = [...editor.drafts];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setDrafts(copy);
    setOpenMenuUid(null);
  }

  function removeDraft(idx: number) {
    if (editor.drafts.length <= 2) {
      onToast('At least two stops required.', 'error');
      return;
    }
    const copy = [...editor.drafts];
    copy.splice(idx, 1);
    setDrafts(copy);
    setOpenMenuUid(null);
  }

  function insertBelow(idx: number) {
    const copy = [...editor.drafts];
    copy.splice(idx + 1, 0, newStopDraft());
    setDrafts(copy);
  }

  function handlePreview() {
    if (editor.drafts.length < 2) {
      onToast('At least two stops are required.', 'error');
      return;
    }
    if (editor.drafts.some((d) => !d.name.trim())) {
      onToast('Enter all stops before previewing.', 'error');
      return;
    }
    // Check duplicate stops, allowing only circular first/last repetition
    const seen = new Map<string, number>();
    for (let i = 0; i < editor.drafts.length; i++) {
      const key = (editor.drafts[i].placeId || editor.drafts[i].name).trim().toLowerCase();
      if (seen.has(key)) {
        const prevIdx = seen.get(key)!;
        const isCircular = prevIdx === 0 && i === editor.drafts.length - 1;
        if (!isCircular) {
          onToast(`Duplicate stop detected: ${editor.drafts[i].name}`, 'error');
          return;
        }
      }
      seen.set(key, i);
    }
    if (!editor.drafts.some((d) => TIME_REGEX.test(d.time.trim()))) {
      onToast('Enter all stops and at least one valid time.', 'error');
      return;
    }
    onPreview(editor);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={isEditing ? 'Correction Route' : 'Add Route'}
        subtitle="Add times where known. At least one stop must have a valid time. Preview the route before publishing."
        onBack={onBack}
      />

      <div className="space-y-3">
        <SecondaryButton
          className="w-full"
          onClick={() => setDrafts([newStopDraft(), ...editor.drafts])}
        >
          <Plus className="h-4 w-4" />
          <span>Add Start</span>
        </SecondaryButton>

        <div className="space-y-2.5">
          {editor.drafts.map((draft, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === editor.drafts.length - 1;
            const badgeClasses = isFirst
              ? 'bg-[#137A55] text-white'
              : isLast
                ? 'bg-[#E05A1E] text-white'
                : 'bg-[#DCE9F8] text-[#153456]';

            // Exclude stops already selected in other rows (except allowing endpoint circular pick)
            const usedIds = new Set(
              editor.drafts
                .filter((d, i) => d.uid !== draft.uid && d.placeId && !(isLast && i === 0) && !(isFirst && i === editor.drafts.length - 1))
                .map((d) => d.placeId!),
            );
            const q = draft.name.trim().toLowerCase();
            const suggestions =
              focusedUid === draft.uid && q.length >= 1
                ? places
                    .filter((p) => {
                      if (usedIds.has(p.id)) return false;
                      const label = placeDisplayName(p).toLowerCase();
                      return (
                        label.includes(q) ||
                        (p.names.hi ?? '').toLowerCase().includes(q) ||
                        (p.names.pa ?? '').toLowerCase().includes(q) ||
                        p.id.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 8)
                : [];

            return (
              <div
                key={draft.uid}
                className="relative flex flex-wrap items-center gap-2 rounded-2xl border border-[#E6DFD4] bg-[#F7F4EE] p-2.5 sm:flex-nowrap"
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold tabular-nums ${badgeClasses}`}
                >
                  {idx + 1}
                </div>

                <div className="relative min-w-[160px] flex-1">
                  <input
                    type="text"
                    value={draft.name}
                    onFocus={() => setFocusedUid(draft.uid)}
                    onBlur={() => setTimeout(() => setFocusedUid((cur) => (cur === draft.uid ? null : cur)), 160)}
                    onChange={(e) => handleNameChange(draft.uid, e.target.value)}
                    placeholder={isFirst ? 'Start stop' : isLast ? 'Destination' : 'Stop name'}
                    className="w-full rounded-lg border border-transparent bg-transparent px-2 py-2 text-sm font-medium text-[#161B22] placeholder:text-[#7B8798] focus:border-[#C0D7F0] focus:bg-white focus:outline-none"
                  />
                  {suggestions.length > 0 && (
                    <div className="absolute right-0 left-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-xl border border-[#D4DCE6] bg-white py-1 shadow-lg">
                      {suggestions.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectPlace(draft.uid, p);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-[#EAF2FB]"
                        >
                          <span className="font-medium text-[#161B22]">{placeDisplayName(p)}</span>
                          <span className="ml-2 truncate text-xs text-[#64748B]">
                            {[p.names.hi, p.names.pa].filter(Boolean).join(' · ') || p.id}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <div
                    className={`relative flex h-10 items-center rounded-xl border px-2.5 transition-colors ${
                      draft.time
                        ? 'border-[#B9CFE6] bg-[#EAF2FB] text-[#153456]'
                        : 'border-[#A9C3DF] bg-[#F4F8FD] text-[#245B8F]'
                    }`}
                  >
                    <Clock className="mr-1.5 h-3.5 w-3.5 shrink-0 opacity-80" />
                    <input
                      type="time"
                      value={draft.time}
                      onChange={(e) => handleTimeChange(draft.uid, e.target.value)}
                      aria-label={`Time for stop ${idx + 1}`}
                      className="w-[82px] bg-transparent font-mono text-xs font-medium tabular-nums focus:outline-none"
                    />
                    {draft.time && (
                      <button
                        type="button"
                        onClick={() => handleTimeChange(draft.uid, '')}
                        className="ml-1 text-xs font-semibold text-[#64748B] hover:text-[#B42318]"
                        title="Clear time"
                        aria-label="Clear time"
                      >
                        ×
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => insertBelow(idx)}
                    title="Insert stop below"
                    aria-label="Insert stop below"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#137A55] text-white transition-colors hover:bg-[#0E6143]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenMenuUid((cur) => (cur === draft.uid ? null : draft.uid))}
                      aria-label="Stop options"
                      className="flex h-9 w-8 items-center justify-center rounded-lg text-[#535E6E] hover:bg-black/5"
                    >
                      <MoreVertical className="h-4 w-4" />
                    </button>
                    {openMenuUid === draft.uid && (
                      <div className="absolute top-10 right-0 z-30 w-40 rounded-xl border border-[#D4DCE6] bg-white py-1 shadow-lg">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveDraft(idx, -1)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#161B22] hover:bg-[#F5F7FA] disabled:opacity-40"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                          <span>Move Up</span>
                        </button>
                        <button
                          type="button"
                          disabled={idx === editor.drafts.length - 1}
                          onClick={() => moveDraft(idx, 1)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#161B22] hover:bg-[#F5F7FA] disabled:opacity-40"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                          <span>Move Down</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDraft(idx)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[#B42318] hover:bg-[#FFF1EE]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove Stop</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <SecondaryButton
          className="w-full"
          onClick={() => setDrafts([...editor.drafts, newStopDraft()])}
        >
          <Plus className="h-4 w-4" />
          <span>Add Stop at End</span>
        </SecondaryButton>

        <div className="pt-4">
          <FieldLabel htmlFor="route-service-name">Service / Bus Name (optional)</FieldLabel>
          <TextInput
            id="route-service-name"
            value={editor.service}
            onChange={(e) => onUpdate({ ...editor, service: e.target.value })}
            placeholder="e.g. Rajasthan Roadways Express"
          />
        </div>

        <div className="pt-3">
          <PrimaryButton className="w-full" onClick={handlePreview}>
            Preview Route →
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
};
