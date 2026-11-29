import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOfflinePreparation, requestPersistentStorage } from '@/modules/invoices/application/offline-preparation';
import { ApplicationError } from '@/shared/application/application-error';
import type { OfflineCredentialRecord } from '@/modules/invoices/application/offline-invoice-ports';

const assignment = { id: 'a'.repeat(24), thirdPartyId: 't'.repeat(24), vehicleId: 'b'.repeat(24), vehiclePlate: 'ABC123',
  driver: { id: 'c'.repeat(24), name: 'Conductor' }, status: 'ACTIVE' as const, startedAt: '2026-01-01T00:00:00.000Z', endedAt: null, version: 1 };
type IssuedCredential = { credential: string; expiresAt: string; subject: string; thirdPartyId: string; assignmentIds: string[] };
afterEach(() => vi.useRealTimers());

function fixture(options: { issue?: () => Promise<IssuedCredential>; assignments?: readonly typeof assignment[] } = {}) {
  let contextGeneration = 1;
  let currentThirdPartyId = assignment.thirdPartyId;
  let isDriver = true;
  let currentAssignments = options.assignments ?? [assignment];
  const issued = options.issue ?? vi.fn(async () => ({ credential: 'signed', expiresAt: '2026-12-01T00:00:00.000Z', subject: 'driver',
    thirdPartyId: assignment.thirdPartyId, assignmentIds: [assignment.id] }));
  const signedAssignments = new Map<string, readonly string[]>();
  const issueApi = vi.fn(async () => {
    const result = await issued();
    signedAssignments.set(result.credential, result.assignmentIds);
    return result;
  });
  let savedCredential: OfflineCredentialRecord | null = null;
  const queue = { getCredential: vi.fn(async () => savedCredential),
    saveCredential: vi.fn(async (record: OfflineCredentialRecord) => { savedCredential = record; }), removeCredential: vi.fn(async () => {}),
    list: vi.fn(async () => []), listCredentials: vi.fn(async () => []), };
  const states: unknown[] = [];
  const coordinator = createOfflinePreparation({
    api: { issueOfflineCredential: issueApi } as never,
    assignments: { listAssignments: vi.fn(async () => ({ items: currentAssignments, page: 1, pageSize: 100, total: currentAssignments.length })) } as never,
    context: { getState: () => ({ status: 'ready', generation: contextGeneration, activeContext: { kind: 'ORGANIZATION', organizationType: 'THIRD_PARTY',
      organizationId: currentThirdPartyId, authorization: { subject: 'driver', scope: { kind: 'organization', companyId: null, thirdPartyId: currentThirdPartyId } } } }),
      capture: () => { const generation = contextGeneration; const thirdPartyId = currentThirdPartyId;
        return { scope: { kind: 'organization', companyId: null, thirdPartyId }, signal: new AbortController().signal,
          isCurrent: () => generation === contextGeneration && thirdPartyId === currentThirdPartyId, release: vi.fn() }; } } as never,
    authorization: { getState: () => ({ snapshot: { roles: isDriver ? ['DRIVER'] : [] } }) } as never,
    queue: queue as never, publicJwks: [{ kid: 'k' }],
    verifyCredential: vi.fn(async record => {
      const assignmentIds = signedAssignments.get(record.credential);
      if (!assignmentIds || assignmentIds.length !== record.assignmentIds.length || assignmentIds.some(id => !record.assignmentIds.includes(id))) return null;
      return { sub: record.subject, thirdPartyId: record.thirdPartyId, assignmentIds,
        scope: 'invoice:offline-capture' as const, iss: 'invoice-app' as const, aud: 'invoice-offline-capture' as const, iat: 1, exp: 2, jti: 'jti' };
    }),
    loadQrDecoder: vi.fn(async () => ({ preload: vi.fn(async () => {}), openCamera: vi.fn(), decodeImage: vi.fn() })),
  }, state => states.push(state));
  return { coordinator, queue, issued: issueApi, states,
    setGeneration(value: number) { contextGeneration = value; },
    setThirdParty(value: string) { currentThirdPartyId = value; },
    setDriver(value: boolean) { isDriver = value; },
    setAssignments(value: readonly typeof assignment[]) { currentAssignments = value; } };
}

describe('offline preparation', () => {
  it('detects granted, denied and unavailable persistent storage', async () => {
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist: vi.fn().mockResolvedValue(true) } });
    await expect(requestPersistentStorage()).resolves.toBe(true);
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist: vi.fn().mockResolvedValue(false) } });
    await expect(requestPersistentStorage()).resolves.toBe(false);
    Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist: vi.fn().mockRejectedValue(new Error()) } });
    await expect(requestPersistentStorage()).resolves.toBe(false);
  });

  it('does not issue a credential for a non-driver context', async () => {
    const snapshots: unknown[] = [];
    const coordinator = createOfflinePreparation({
      api: { issueOfflineCredential: vi.fn() } as never,
      assignments: {} as never,
      context: { getState: () => ({ status: 'ready', activeContext: {
        kind: 'ORGANIZATION', organizationType: 'THIRD_PARTY', organizationId: 'tp',
        authorization: { subject: 'u', scope: { kind: 'organization', companyId: null, thirdPartyId: 'tp' } },
      } }) } as never,
      authorization: { getState: () => ({ snapshot: { roles: ['COMPANY_ADMIN'] } }) },
      queue: {} as never, publicJwks: [{ kid: 'k' }], verifyCredential: vi.fn(), loadQrDecoder: vi.fn(),
    }, value => snapshots.push(value));
    await coordinator.prepare();
    expect(snapshots.at(-1)).toMatchObject({ state: 'idle' });
    expect((coordinator as { dispose?: () => void }).dispose).toBeTypeOf('function');
    coordinator.dispose();
  });

  it('coalesces concurrent preparation and reuses a verified credential for the same active assignments', async () => {
    const f = fixture();
    await Promise.all([f.coordinator.prepare(), f.coordinator.prepare(), f.coordinator.prepare()]);
    expect(f.issued).toHaveBeenCalledOnce();
    expect(f.queue.saveCredential).toHaveBeenCalledOnce();
    expect(f.states.at(-1)).toMatchObject({ state: 'ready', assignments: 1 });
    const record = f.queue.saveCredential.mock.calls[0]?.[0];
    expect(record).toBeDefined();
    f.queue.getCredential.mockResolvedValue(record as never);
    await f.coordinator.prepare();
    expect(f.issued).toHaveBeenCalledOnce();
    f.coordinator.dispose();
  });

  it('invalidates an obsolete late response when the third party changes', async () => {
    let finishOld!: (value: { credential: string; expiresAt: string; subject: string; thirdPartyId: string; assignmentIds: string[] }) => void;
    const nextThirdPartyId = 'u'.repeat(24);
    const newAssignment = { ...assignment, id: 'd'.repeat(24), thirdPartyId: nextThirdPartyId };
    const issue = vi.fn<() => Promise<IssuedCredential>>().mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockResolvedValueOnce({ credential: 'signed-new', expiresAt: '2026-12-01T00:00:00.000Z', subject: 'driver', thirdPartyId: nextThirdPartyId, assignmentIds: [newAssignment.id] });
    const f = fixture({ issue, assignments: [assignment] });
    const oldWork = f.coordinator.prepare();
    await vi.waitFor(() => expect(issue).toHaveBeenCalledOnce());
    f.setGeneration(2);
    f.setThirdParty(nextThirdPartyId);
    f.setAssignments([newAssignment]);
    const newWork = f.coordinator.prepare();
    finishOld({ credential: 'signed-old', expiresAt: '2026-12-01T00:00:00.000Z', subject: 'driver', thirdPartyId: assignment.thirdPartyId, assignmentIds: [assignment.id] });
    await Promise.all([oldWork, newWork]);
    await Promise.resolve();
    const saved = f.queue.saveCredential.mock.calls.map(call => call[0]);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ credential: 'signed-new', assignmentIds: [newAssignment.id] });
    f.coordinator.dispose();
  });

  it('reissues exactly once when an assignment keeps its id but changes vehicle', async () => {
    const f = fixture();
    await f.coordinator.prepare();
    f.setAssignments([{ ...assignment, vehicleId: 'e'.repeat(24) }]);
    await Promise.all([f.coordinator.prepare(), f.coordinator.prepare()]);
    expect(f.issued).toHaveBeenCalledTimes(2);
    expect(f.queue.saveCredential).toHaveBeenCalledTimes(2);
    expect(f.queue.saveCredential.mock.calls.at(-1)?.[0].assignments).toEqual([expect.objectContaining({ vehicleId: 'e'.repeat(24) })]);
    f.coordinator.dispose();
  });

  it('uses a bounded retry for transient preparation failures', async () => {
    vi.useFakeTimers();
    const f = fixture({ issue: vi.fn<() => Promise<IssuedCredential>>(async () => { throw new ApplicationError('NETWORK'); }) });
    await f.coordinator.prepare();
    expect(f.issued).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(2_000);
    await vi.advanceTimersByTimeAsync(4_000);
    await vi.advanceTimersByTimeAsync(8_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(f.issued).toHaveBeenCalledTimes(4);
    expect(f.states.at(-1)).toMatchObject({ state: 'degraded', reason: 'NETWORK' });
    f.coordinator.dispose();
  });

  it('recovers on the bounded retry and cancels a pending retry on logout', async () => {
    vi.useFakeTimers();
    const recovered = vi.fn<() => Promise<IssuedCredential>>()
      .mockRejectedValueOnce(new ApplicationError('NETWORK'))
      .mockResolvedValueOnce({ credential: 'signed-recovered', expiresAt: '2026-12-01T00:00:00.000Z', subject: 'driver',
        thirdPartyId: assignment.thirdPartyId, assignmentIds: [assignment.id] });
    const f = fixture({ issue: recovered });
    await f.coordinator.prepare();
    expect(f.states.at(-1)).toMatchObject({ state: 'degraded', reason: 'NETWORK' });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(f.issued).toHaveBeenCalledTimes(2);
    expect(f.states.at(-1)).toMatchObject({ state: 'ready' });

    const failing = fixture({ issue: vi.fn<() => Promise<IssuedCredential>>(async () => { throw new ApplicationError('TIMEOUT'); }) });
    await failing.coordinator.prepare();
    failing.setDriver(false);
    await failing.coordinator.prepare();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(failing.issued).toHaveBeenCalledOnce();
    expect(failing.states.at(-1)).toMatchObject({ state: 'idle' });
    f.coordinator.dispose(); failing.coordinator.dispose();
  });
});
