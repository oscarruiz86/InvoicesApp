import type { AssignmentApi, AssignmentDto } from '@/modules/fleet/application/fleet-api';
import type { PermissionScope } from '@/modules/authentication/domain/permissions';
import type { InvoiceApi } from './invoice-api';
import type { QrDecoderLoader } from './qr-decoder';
import type { OfflineCredentialPublicJwk, OfflineCredentialRecord, OfflineCredentialVerifier, OfflineInvoiceQueuePort } from './offline-invoice-ports';
import { ApplicationError } from '@/shared/application/application-error';

export type OfflinePreparationState = 'idle' | 'preparing' | 'ready' | 'degraded' | 'expired';
export type OfflinePreparationReason = 'NO_ACTIVE_ASSIGNMENTS' | 'STORAGE_NOT_PERSISTENT' | 'NETWORK' | 'TIMEOUT' | 'UNAVAILABLE' | 'PREPARATION_FAILED';
export interface OfflinePreparationSnapshot {
  readonly state: OfflinePreparationState;
  readonly assignments: number;
  readonly expiresAt: string | null;
  readonly persistent: boolean | null;
  readonly reason: OfflinePreparationReason | null;
  readonly pending: number;
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
    return await navigator.storage.persist();
  } catch { return false; }
}

export interface OfflinePreparationDeps {
  readonly api: InvoiceApi;
  readonly assignments: AssignmentApi;
  readonly context: OfflinePreparationContext;
  readonly authorization: OfflinePreparationAuthorization;
  readonly queue: OfflineInvoiceQueuePort;
  readonly publicJwks: readonly OfflineCredentialPublicJwk[];
  readonly verifyCredential: OfflineCredentialVerifier;
  readonly loadQrDecoder: QrDecoderLoader;
}
export interface OfflinePreparationContext {
  getState(): { status: string; generation?: number; activeContext: { kind: string; organizationType?: string; organizationId?: string; authorization: { subject: string; scope: PermissionScope } } | null; };
  capture(): { scope: PermissionScope; signal: AbortSignal; isCurrent(): boolean; release(): void };
}
export interface OfflinePreparationAuthorization {
  getState(): { snapshot: { roles: readonly string[] } | null };
}

/** Prepares the driver's local capture context once per context generation. */
export function createOfflinePreparation(deps: OfflinePreparationDeps, onChange: (snapshot: OfflinePreparationSnapshot) => void) {
  let generation = 0;
  let controller: AbortController | undefined;
  let currentCapture: ReturnType<OfflinePreparationContext['capture']> | undefined;
  let activeKey: string | undefined;
  let retryAttempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  const inFlight = new Map<string, Promise<void>>();
  let disposed = false;
  const publish = (snapshot: OfflinePreparationSnapshot) => { if (!disposed) onChange(snapshot); };
  async function prepare(): Promise<void> {
    clearTimeout(retryTimer); retryTimer = undefined;
    const auth = deps.authorization.getState();
    const context = deps.context.getState();
    const subject = context.activeContext?.authorization.subject;
    const thirdPartyId = context.activeContext?.kind === 'ORGANIZATION' && context.activeContext.organizationType === 'THIRD_PARTY'
      ? context.activeContext.organizationId : null;
    const isDriver = Boolean(auth.snapshot?.roles.includes('DRIVER'));
    if (!isDriver || !subject || !thirdPartyId || !deps.publicJwks.length || context.status !== 'ready') {
      clearTimeout(retryTimer); retryTimer = undefined; retryAttempt = 0;
      if (activeKey) inFlight.delete(activeKey);
      generation++; activeKey = undefined; controller?.abort(); currentCapture?.release(); controller = undefined; currentCapture = undefined;
      publish({ state: 'idle', assignments: 0, expiresAt: null, persistent: null, reason: null, pending: 0 });
      return;
    }
    const key = `${subject}\u0000${thirdPartyId}\u0000${context.generation ?? 0}`;
    const pending = inFlight.get(key);
    if (pending) return pending;
    if (activeKey !== key) {
      clearTimeout(retryTimer); retryTimer = undefined; retryAttempt = 0;
      if (activeKey) inFlight.delete(activeKey);
      controller?.abort(); currentCapture?.release();
    }
    activeKey = key;
    const localGeneration = ++generation;
    const current = deps.context.capture();
    currentCapture = current;
    controller = new AbortController();
    const signal = AbortSignal.any([current.signal, controller.signal]);
    publish({ state: 'preparing', assignments: 0, expiresAt: null, persistent: null, reason: null, pending: 0 });
    const work = (async () => { try {
      const [persistent, page] = await Promise.all([
        requestPersistentStorage(),
        deps.assignments.listAssignments(current.scope, { page: 1, pageSize: 100, sort: 'startedAt', direction: 'desc', status: 'ACTIVE' }, signal),
      ]);
      if (signal.aborted || localGeneration !== generation || !current.isCurrent()) return;
      const active = page.items.filter(value => value.thirdPartyId === thirdPartyId && value.status === 'ACTIVE')
        .sort((a, b) => a.id.localeCompare(b.id) || a.vehicleId.localeCompare(b.vehicleId));
      if (!active.length) { await deps.queue.removeCredential(subject, thirdPartyId); throw new Error('NO_ACTIVE_ASSIGNMENTS'); }
      if (!navigator.onLine) throw new Error('NETWORK_UNAVAILABLE');
      const assignmentIds = active.map(value => value.id);
      const existing = await deps.queue.getCredential(subject, thirdPartyId);
      const cachedClaims = existing ? await deps.verifyCredential(existing, deps.publicJwks) : null;
      const cachedIds = cachedClaims ? [...cachedClaims.assignmentIds].sort() : [];
      const cachedAssignments = existing ? [...existing.assignments].sort((a, b) => a.id.localeCompare(b.id) || a.vehicleId.localeCompare(b.vehicleId)) : [];
      const sameAssignments = cachedIds.length === assignmentIds.length && cachedIds.every((value, index) => value === assignmentIds[index])
        && cachedAssignments.length === active.length
        && cachedAssignments.every((value, index) => value.id === active[index]?.id && value.vehicleId === active[index]?.vehicleId);
      let record: OfflineCredentialRecord | null = existing && cachedClaims && sameAssignments
        ? { ...existing, assignments: active.map(toCachedAssignment) } : null;
      if (!record) {
        const issued = await deps.api.issueOfflineCredential(current.scope, active.map(value => ({ assignmentId: value.id, vehicleId: value.vehicleId })), signal);
        if (signal.aborted || localGeneration !== generation || !current.isCurrent()) return;
        record = { id: `${subject}:${thirdPartyId}`, subject, thirdPartyId, credential: issued.credential, expiresAt: issued.expiresAt,
          assignmentIds: issued.assignmentIds, assignments: active.filter(value => issued.assignmentIds.includes(value.id)).map(toCachedAssignment), updatedAt: new Date().toISOString() };
        if (!await deps.verifyCredential(record, deps.publicJwks)) throw new Error('INVALID_OFFLINE_CREDENTIAL');
      }
      if (signal.aborted || localGeneration !== generation || !current.isCurrent()) return;
      await (await deps.loadQrDecoder()).preload?.();
      await deps.queue.saveCredential(record);
      const pending = (await deps.queue.list(subject, thirdPartyId)).filter(value => !['SYNCHRONIZED', 'LINKED', 'REJECTED'].includes(value.status)).length;
      retryAttempt = 0; clearTimeout(retryTimer); retryTimer = undefined;
      publish({ state: 'ready', assignments: record.assignmentIds.length, expiresAt: record.expiresAt, persistent, reason: persistent === false ? 'STORAGE_NOT_PERSISTENT' : null, pending });
    } catch (error) {
      if (!signal.aborted && localGeneration === generation) {
        const noAssignments = error instanceof Error && error.message === 'NO_ACTIVE_ASSIGNMENTS';
        const transientCode = error instanceof ApplicationError && ['NETWORK', 'TIMEOUT', 'UNAVAILABLE'].includes(error.code)
          ? error.code as 'NETWORK' | 'TIMEOUT' | 'UNAVAILABLE'
          : error instanceof Error && error.message === 'NETWORK_UNAVAILABLE' ? 'NETWORK' : null;
        publish({ state: 'degraded', assignments: 0, expiresAt: null, persistent: null,
          reason: noAssignments ? 'NO_ACTIVE_ASSIGNMENTS' : transientCode ?? 'PREPARATION_FAILED', pending: 0 });
        const transient = error instanceof ApplicationError && ['NETWORK', 'TIMEOUT', 'UNAVAILABLE'].includes(error.code)
          || error instanceof Error && error.message === 'NETWORK_UNAVAILABLE';
        if (transient && navigator.onLine && retryAttempt < 3) {
          const delay = Math.min(30_000, 2_000 * (2 ** retryAttempt++));
          retryTimer = setTimeout(() => { retryTimer = undefined; void prepare(); }, delay);
        }
      }
    } finally {
      current.release();
      if (currentCapture === current) { currentCapture = undefined; controller = undefined; }
    } })();
    inFlight.set(key, work);
    try { await work; } finally { if (inFlight.get(key) === work) inFlight.delete(key); }
  }
  return { prepare, retry() { retryAttempt = 0; clearTimeout(retryTimer); retryTimer = undefined; void prepare(); },
    dispose() { disposed = true; generation++; clearTimeout(retryTimer); retryTimer = undefined; controller?.abort(); currentCapture?.release(); controller = undefined; currentCapture = undefined; inFlight.clear(); } };
}

function toCachedAssignment(value: AssignmentDto) {
  return { ...value, status: 'ACTIVE' as const, endedAt: null };
}
