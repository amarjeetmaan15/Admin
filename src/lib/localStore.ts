import type { PlacePayload, PlaceRow, RoutePayload, RouteRow, Session, UiLanguage } from '../types';

const KEYS = {
  places: 'bustime_admin_places_v1',
  routes: 'bustime_admin_routes_v1',
  revision: 'bustime_admin_revision_v1',
  session: 'bustime_admin_session_v1',
  lang: 'bustime_admin_lang_v1',
} as const;

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function normalizePlaceRow(p: PlacePayload): PlaceRow {
  return {
    id: String(p.id),
    kind: typeof p.kind === 'string' && p.kind ? p.kind : 'place',
    names: p.name && typeof p.name === 'object' ? p.name : {},
    city: typeof p.city === 'string' && p.city.trim() ? p.city : null,
    district: typeof p.district === 'string' && p.district.trim() ? p.district : null,
    payload: p,
  };
}

export function normalizeRouteRow(r: RoutePayload): RouteRow {
  const timeVal = typeof r.time === 'string' && r.time.trim() && r.time !== 'null' ? r.time : null;
  return {
    id: String(r.id),
    payload: r,
    fromId: String(r.from ?? ''),
    toId: String(r.to ?? ''),
    time: timeVal,
  };
}

export const localStore = {
  getSession(): Session | null {
    const s = safeReadJson<Session | null>(KEYS.session, null);
    if (!s || !s.access || !s.refresh) return null;
    return s;
  },
  setSession(session: Session | null): void {
    if (!session) localStorage.removeItem(KEYS.session);
    else safeWriteJson(KEYS.session, session);
  },
  getLanguage(): UiLanguage {
    const raw = localStorage.getItem(KEYS.lang);
    if (raw === 'HI' || raw === 'PA' || raw === 'EN') return raw;
    return 'EN';
  },
  setLanguage(lang: UiLanguage): void {
    localStorage.setItem(KEYS.lang, lang);
  },
  getRevision(): number | null {
    const raw = localStorage.getItem(KEYS.revision);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  },
  setRevision(revision: number): void {
    localStorage.setItem(KEYS.revision, String(revision));
  },
  getAllPlaces(): PlaceRow[] {
    const rows = safeReadJson<PlaceRow[]>(KEYS.places, []);
    return [...rows].sort((a, b) => a.id.localeCompare(b.id));
  },
  getAllRoutes(): RouteRow[] {
    const rows = safeReadJson<RouteRow[]>(KEYS.routes, []);
    return [...rows].sort((a, b) => {
      const f = a.fromId.localeCompare(b.fromId);
      if (f !== 0) return f;
      const t = a.toId.localeCompare(b.toId);
      if (t !== 0) return t;
      return (a.time ?? '').localeCompare(b.time ?? '');
    });
  },
  putPlace(row: PlaceRow): void {
    const map = new Map(safeReadJson<PlaceRow[]>(KEYS.places, []).map((p) => [p.id, p]));
    map.set(row.id, row);
    safeWriteJson(KEYS.places, Array.from(map.values()));
  },
  deletePlace(id: string): void {
    const next = safeReadJson<PlaceRow[]>(KEYS.places, []).filter((p) => p.id !== id);
    safeWriteJson(KEYS.places, next);
  },
  putRoute(row: RouteRow): void {
    const map = new Map(safeReadJson<RouteRow[]>(KEYS.routes, []).map((r) => [r.id, r]));
    map.set(row.id, row);
    safeWriteJson(KEYS.routes, Array.from(map.values()));
  },
  deleteRoute(id: string): void {
    const next = safeReadJson<RouteRow[]>(KEYS.routes, []).filter((r) => r.id !== id);
    safeWriteJson(KEYS.routes, next);
  },
  replaceSnapshot(places: PlaceRow[], routes: RouteRow[], revision: number): void {
    safeWriteJson(KEYS.places, places);
    safeWriteJson(KEYS.routes, routes);
    localStore.setRevision(revision);
  },
  async seedIfEmpty(): Promise<void> {
    if (localStore.getRevision() !== null) return;
    const response = await fetch('/routes.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Could not load initial routes.json snapshot.');
    const root = (await response.json()) as {
      places?: PlacePayload[];
      routes?: RoutePayload[];
      snapshotRevision?: number;
    };
    const places = (root.places ?? []).map(normalizePlaceRow);
    const routes = (root.routes ?? []).map(normalizeRouteRow);
    const revision = Number(root.snapshotRevision ?? 0);
    localStore.replaceSnapshot(places, routes, revision);
  },
};
