import { Config } from './config';
import { localStore } from './localStore';
import type {
  AdConfig,
  AnalyticsEvent,
  BusOperator,
  PlacePayload,
  RoutePayload,
  Session,
} from '../types';

function parseError(text: string, code: number): string {
  try {
    const obj = JSON.parse(text) as Record<string, unknown>;
    const msg = obj.message ?? obj.error ?? obj.msg ?? obj.error_description;
    if (typeof msg === 'string' && msg.trim()) return msg;
  } catch {
    // ignore JSON parse failure
  }
  return `HTTP ${code}`;
}

export class SupabaseApi {
  session: Session | null = localStore.getSession();
  private refreshPromise: Promise<Session> | null = null;

  private async request(
    path: string,
    options: {
      method?: string;
      body?: unknown;
      auth?: boolean;
      prefer?: string;
    } = {},
  ): Promise<string> {
    const { method = 'GET', body, auth = true, prefer } = options;
    const headers: Record<string, string> = {
      apikey: Config.SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Cache-Control': 'no-store',
    };
    if (prefer) headers.Prefer = prefer;
    if (auth && this.session) headers.Authorization = `Bearer ${this.session.access}`;

    const res = await fetch(`${Config.SUPABASE_URL.replace(/\/$/, '')}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(parseError(text, res.status));
    }
    return text;
  }

  async signIn(email: string, password: string): Promise<Session> {
    const raw = await this.request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email, password },
      auth: false,
    });
    const j = JSON.parse(raw) as {
      access_token: string;
      refresh_token: string;
      expires_in?: number;
      user?: { id?: string };
    };
    if (j.user?.id !== Config.OWNER_UID) {
      throw new Error('This account is not the authorized owner.');
    }
    const session: Session = {
      access: j.access_token,
      refresh: j.refresh_token,
      expiresAt: Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
    };
    this.session = session;
    localStore.setSession(session);
    return session;
  }

  async refresh(): Promise<Session> {
    const old = this.session;
    if (!old) throw new Error('Please sign in again.');
    const raw = await this.request('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: old.refresh },
      auth: false,
    });
    const j = JSON.parse(raw) as {
      access_token: string;
      refresh_token: string;
      expires_in?: number;
      user?: { id?: string };
    };
    if (j.user?.id !== Config.OWNER_UID) {
      throw new Error('This account is not the authorized owner.');
    }
    const session: Session = {
      access: j.access_token,
      refresh: j.refresh_token,
      expiresAt: Math.floor(Date.now() / 1000) + (j.expires_in ?? 3600),
    };
    this.session = session;
    localStore.setSession(session);
    return session;
  }

  signOut(): void {
    this.session = null;
    localStore.setSession(null);
  }

  private async ensureToken(): Promise<void> {
    if (!this.session) throw new Error('Please sign in again.');
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.session.expiresAt >= nowSec + 90) return;
    if (!this.refreshPromise) {
      this.refreshPromise = this.refresh().finally(() => {
        this.refreshPromise = null;
      });
    }
    await this.refreshPromise;
  }

  async publish<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
    await this.ensureToken();
    return JSON.parse(await this.request('/functions/v1/mdm-publish', { method: 'POST', body })) as T;
  }

  async history<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
    await this.ensureToken();
    return JSON.parse(await this.request('/functions/v1/mdm-history', { method: 'POST', body })) as T;
  }

  async snapshot(): Promise<{ places?: PlacePayload[]; routes?: RoutePayload[]; snapshotRevision?: number }> {
    return JSON.parse(
      await this.request('/functions/v1/bustime-data-sync?action=snapshot', { method: 'GET', auth: false }),
    );
  }

  async syncStatus(): Promise<Array<{ revision?: number }>> {
    return JSON.parse(
      await this.request('/functions/v1/bustime-data-sync?action=status', { method: 'GET', auth: false }),
    );
  }

  async syncChanges(
    since: number,
    offset: number,
  ): Promise<
    Array<{
      entity_id?: string;
      entity_type?: string;
      operation?: string;
      revision?: number;
      payload?: PlacePayload | RoutePayload;
    }>
  > {
    return JSON.parse(
      await this.request(
        `/functions/v1/bustime-data-sync?action=changes&since=${encodeURIComponent(since)}&offset=${encodeURIComponent(offset)}`,
        { method: 'GET', auth: false },
      ),
    );
  }

  async uploadAdPoster(path: string, file: File): Promise<string> {
    await this.ensureToken();
    const safePath = path
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const base = Config.SUPABASE_URL.replace(/\/$/, '');
    const res = await fetch(`${base}/storage/v1/object/ads-posters/${safePath}`, {
      method: 'POST',
      headers: {
        apikey: Config.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${this.session!.access}`,
        'Content-Type': file.type,
        'x-upsert': 'false',
      },
      body: file,
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Poster upload failed (HTTP ${res.status}): ${detail}`);
    }
    return `${base}/storage/v1/object/public/ads-posters/${safePath}`;
  }

  async deleteAdPoster(savedUrl: string): Promise<void> {
    await this.ensureToken();
    const base = Config.SUPABASE_URL.replace(/\/$/, '');
    const marker = '/storage/v1/object/public/ads-posters/';
    const at = savedUrl.indexOf(marker);
    if (at < 0 || savedUrl.slice(0, at) !== base) {
      throw new Error('The saved poster is not a managed ads-posters file.');
    }
    const rawPath = savedUrl.slice(at + marker.length).split('?')[0];
    const path = decodeURIComponent(rawPath);
    if (!path || path.split('/').some((seg) => !seg || seg === '.' || seg === '..')) {
      throw new Error('The saved poster path is invalid.');
    }
    const current = await this.loadAdSettings();
    const my = { ...(current.my ?? {}), poster_url: '' };
    await this.saveAdSettings({ ...current, my });

    const encoded = path
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    const res = await fetch(`${base}/storage/v1/object/ads-posters/${encoded}`, {
      method: 'DELETE',
      headers: {
        apikey: Config.SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${this.session!.access}`,
      },
    });
    if (!res.ok) {
      const detail = await res.text();
      throw new Error(`Poster URL cleared, but Storage deletion failed (HTTP ${res.status}): ${detail}`);
    }
  }

  async loadAdSettings(): Promise<AdConfig> {
    await this.ensureToken();
    const rows = JSON.parse(
      await this.request('/rest/v1/ad_settings?select=config&id=eq.1', { method: 'GET' }),
    ) as Array<{ config?: AdConfig }>;
    return rows[0]?.config ?? {};
  }

  async saveAdSettings(config: AdConfig): Promise<void> {
    await this.ensureToken();
    await this.request('/rest/v1/ad_settings?on_conflict=id', {
      method: 'POST',
      body: { id: 1, config, updated_at: new Date().toISOString() },
      prefer: 'resolution=merge-duplicates,return=minimal',
    });
  }

  async busOperators(): Promise<BusOperator[]> {
    await this.ensureToken();
    return JSON.parse(
      await this.request('/rest/v1/bus_operators?select=*&order=service_name.asc&limit=500', {
        method: 'GET',
      }),
    ) as BusOperator[];
  }

  async createBusOperator(payload: Record<string, unknown>): Promise<void> {
    await this.ensureToken();
    await this.request('/rest/v1/bus_operators', {
      method: 'POST',
      body: payload,
      prefer: 'return=minimal',
    });
  }

  async updateBusOperator(id: string, payload: Record<string, unknown>): Promise<void> {
    await this.ensureToken();
    await this.request(`/rest/v1/bus_operators?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
      prefer: 'return=minimal',
    });
  }

  async setBusOperatorActive(id: string, active: boolean): Promise<void> {
    await this.ensureToken();
    await this.request(`/rest/v1/bus_operators?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { active },
      prefer: 'return=minimal',
    });
  }

  async deleteBusOperator(id: string): Promise<void> {
    await this.ensureToken();
    await this.request(`/rest/v1/bus_operators?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      prefer: 'return=minimal',
    });
  }

  async addBusOperatorIfMissing(payload: Record<string, unknown>): Promise<boolean> {
    await this.ensureToken();
    const rows = await this.busOperators();
    const service = String(payload.service_name ?? '').trim().toLowerCase();
    const phone = String(payload.phone ?? '').replace(/\D/g, '');
    const location = String(payload.location ?? '').trim().toLowerCase();
    const exists = rows.some((row) => {
      const rowService = (row.service_name || row.operator_name || '').trim().toLowerCase();
      const rowPhone = (row.phone ?? '').replace(/\D/g, '');
      const rowLocation = (row.location ?? '').trim().toLowerCase();
      return rowService === service && rowPhone === phone && rowLocation === location;
    });
    if (exists) return false;
    await this.createBusOperator(payload);
    return true;
  }

  async analyticsEvents(): Promise<AnalyticsEvent[]> {
    await this.ensureToken();
    return JSON.parse(
      await this.request(
        '/rest/v1/analytics_events?select=id,created_at,event_name,section,session_id,properties,app_version,platform&order=created_at.desc&limit=5000',
        { method: 'GET' },
      ),
    ) as AnalyticsEvent[];
  }
}

export const supabaseApi = new SupabaseApi();
