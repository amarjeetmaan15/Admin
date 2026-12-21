import type { HistoryItem, PlaceRow, RouteRow, StopDraft } from '../types';

export const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function makeUid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function newStopDraft(): StopDraft {
  return { uid: makeUid(), placeId: null, name: '', time: '' };
}

export function placeDisplayName(place: PlaceRow | undefined | null, fallbackId?: string): string {
  if (!place) return fallbackId ?? '';
  const n = place.names ?? {};
  return n.en?.trim() || n.hi?.trim() || n.pa?.trim() || place.id;
}

export function normalizePlaceText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function resolvePlaceByName(value: string, places: PlaceRow[]): PlaceRow | undefined {
  const wanted = normalizePlaceText(value);
  if (!wanted) return undefined;
  return places.find((p) => {
    const candidates: string[] = [
      p.id,
      p.names.en ?? '',
      p.names.hi ?? '',
      p.names.pa ?? '',
      placeDisplayName(p),
      ...(Array.isArray(p.payload.aliases) ? p.payload.aliases.map(String) : []),
    ];
    return candidates.some((c) => c && normalizePlaceText(c) === wanted);
  });
}

export function timeToMinutes(value: string): number | null {
  const m = TIME_REGEX.exec(value.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function detectScriptLanguage(value: string): 'en' | 'hi' | 'pa' {
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0x0900 && code <= 0x097f) return 'hi';
    if (code >= 0x0a00 && code <= 0x0a7f) return 'pa';
  }
  return 'en';
}

export function routeStopsWithTimes(route: RouteRow): Array<{ placeId: string; time: string }> {
  const j = route.payload;
  const list: Array<{ placeId: string; time: string }> = [
    { placeId: route.fromId, time: cleanNullableTime(j.time) },
  ];
  if (Array.isArray(j.stops)) {
    for (const s of j.stops) {
      if (typeof s === 'string') {
        list.push({ placeId: s, time: '' });
      } else if (s && typeof s === 'object') {
        list.push({ placeId: String(s.place ?? ''), time: cleanNullableTime(s.time) });
      }
    }
  }
  list.push({ placeId: route.toId, time: cleanNullableTime(j.arrive) });
  return list;
}

export function cleanNullableTime(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'null') return '';
  return trimmed;
}

export function formatIstDate(value: string | undefined): string {
  if (!value) return 'Date unavailable';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

export function historyIdentity(row: HistoryItem): string {
  const base = row.id
    ? String(row.id)
    : `${row.revision}|${row.entity_type}|${row.entity_id}|${row.operation}|${row.created_at ?? ''}`;
  return `${base}|${JSON.stringify(row.before ?? null)}|${JSON.stringify(row.payload ?? null)}`;
}

export function historyChangedSummary(row: HistoryItem): string {
  if (row.operation === 'delete') return 'Moved to Recycle Bin';
  if (!row.before) return 'New or first version in available history';
  const before = row.before;
  const after = row.payload ?? {};
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]));
  const changed = keys.filter(
    (k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null),
  );
  return changed.length === 0 ? 'Re-published · no field changes detected' : changed.join(', ');
}

export function historySourceLabel(source: string | undefined): string {
  const s = (source ?? '').toLowerCase();
  if (s === 'web_admin') return 'Web Admin';
  if (s === 'android_app') return 'Android App';
  if (!s || s === 'legacy') return 'Legacy / Unknown';
  return s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export function historyItemLabel(row: HistoryItem): string {
  const p = row.payload ?? row.before ?? {};
  if (row.entity_type === 'route') {
    const time = typeof p.time === 'string' && p.time.trim() ? ` · ${p.time}` : '';
    return `${String(p.from ?? '?')} → ${String(p.to ?? '?')}${time}`;
  }
  const n = (p.name ?? {}) as Record<string, string | undefined>;
  return n.en?.trim() || n.hi?.trim() || n.pa?.trim() || row.entity_id;
}

export function generateUuidHex(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

export function slugifyPlaceId(source: string): string {
  const slug = source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 65);
  return slug || 'place';
}
