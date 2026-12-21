import { localStore, normalizePlaceRow, normalizeRouteRow } from './localStore';
import { supabaseApi } from './supabaseApi';
import type { PlacePayload, RoutePayload } from '../types';

let syncInFlight: Promise<number> | null = null;

export async function runDeltaSync(): Promise<number> {
  if (syncInFlight) return syncInFlight;
  syncInFlight = (async () => {
    const statusRows = await supabaseApi.syncStatus();
    const status = statusRows[0];
    if (!status) {
      throw new Error('Sync status is unavailable. Local data was kept unchanged.');
    }
    if (status.revision === undefined || status.revision === null) {
      throw new Error('Sync status did not include a revision. Local data was kept unchanged.');
    }
    const target = Number(status.revision);
    if (!Number.isFinite(target) || target < 0) {
      throw new Error('Sync status revision is invalid. Local data was kept unchanged.');
    }
    const saved = localStore.getRevision() ?? 0;
    if (saved > target) {
      throw new Error(
        'Server sync revision is older than this device. Local data was kept unchanged; retry after server sync is restored.',
      );
    }
    if (saved === target) return target;

    const startCursor = saved;
    let maxSeen = saved;
    let offset = 0;

    while (true) {
      const rows = await supabaseApi.syncChanges(startCursor, offset);
      if (rows.length === 0) break;
      for (const row of rows) {
        const id = (row.entity_id ?? '').trim();
        const type = row.entity_type ?? '';
        const operation = row.operation ?? '';
        const revision = Number(row.revision ?? -1);
        if (!id || !Number.isFinite(revision) || revision <= startCursor || revision > target) {
          throw new Error('Sync returned an incomplete or invalid change record. Please retry.');
        }
        if (operation === 'delete') {
          if (type === 'route') localStore.deleteRoute(id);
          else if (type === 'place') localStore.deletePlace(id);
          else throw new Error(`Sync returned an unsupported entity type: ${type}`);
        } else if (operation === 'upsert') {
          if (!row.payload) throw new Error(`Sync returned an empty record for ${id}.`);
          if (type === 'place') localStore.putPlace(normalizePlaceRow(row.payload as PlacePayload));
          else if (type === 'route') localStore.putRoute(normalizeRouteRow(row.payload as RoutePayload));
          else throw new Error(`Sync returned an unsupported entity type: ${type}`);
        } else {
          throw new Error(`Sync returned an unsupported operation: ${operation}`);
        }
        if (revision > maxSeen) maxSeen = revision;
      }
      offset += rows.length;
      if (rows.length < 1000) break;
    }

    if (maxSeen < target) {
      throw new Error(
        `Sync is incomplete (device revision ${maxSeen}, server revision ${target}). Local sync cursor was not advanced; retry.`,
      );
    }
    localStore.setRevision(target);
    return target;
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}

export async function prepareLocalData(): Promise<number> {
  await localStore.seedIfEmpty();
  try {
    return await runDeltaSync();
  } catch (err) {
    // Keep cached snapshot usable if offline, rethrow only when callers explicitly trigger sync
    if (localStore.getRevision() !== null) {
      throw err;
    }
    throw err;
  }
}

export async function reloadFullSnapshot(): Promise<number> {
  const snapshot = await supabaseApi.snapshot();
  const placesJson = snapshot.places;
  const routesJson = snapshot.routes;
  const snapshotRevision = Number(snapshot.snapshotRevision ?? 0);
  if (
    !Array.isArray(placesJson) ||
    !Array.isArray(routesJson) ||
    placesJson.length === 0 ||
    routesJson.length === 0 ||
    snapshotRevision <= 0
  ) {
    throw new Error('Supabase Master Data returned an incomplete snapshot. Local data was kept unchanged.');
  }
  localStore.replaceSnapshot(
    placesJson.map(normalizePlaceRow),
    routesJson.map(normalizeRouteRow),
    snapshotRevision,
  );
  return runDeltaSync();
}
