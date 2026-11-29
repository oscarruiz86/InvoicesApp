import { afterAll, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { connectMongo, closeMongo } from '@/shared/infrastructure/mongodb/connection';
import { createMongoOfflineCredentialIdempotencyRepository } from '@/modules/invoice-sync/infrastructure/mongodb/offline-credential-idempotency-repository';
import { createOfflineCredentialIssuer } from '@/modules/invoice-sync/application/offline-credential';
import { offlineCredentialFailureResponse } from '@/bootstrap/offline-credential-endpoint';

const uri = process.env.MONGODB_TEST_URI;
if (!uri || !new URL(uri).pathname.endsWith('_test')) throw new Error('MONGODB_TEST_URI debe indicar una base aislada terminada en _test');
afterAll(closeMongo);

it('retains one shared credential for concurrent writers and replaces an expired result', async () => {
  const connection = await connectMongo(uri);
  const repository = createMongoOfflineCredentialIdempotencyRepository(async () => connection);
  const secondRepository = createMongoOfflineCredentialIdempotencyRepository(async () => connection);
  const key = randomUUID().replaceAll('-', '').padEnd(64, 'a').slice(0, 64);
  const now = new Date('2026-11-29T12:00:00.000Z');
  const first = { credential: 'signed-first', expiresAt: new Date(now.getTime() + 3600_000).toISOString(), subject: 'subject-1', thirdPartyId: 'third-party-1', assignmentIds: ['assignment-1'] };
  const other = { ...first, credential: 'signed-second' };
  try {
    const concurrent = await Promise.all([
      repository.putIfAbsent({ key, value: first, expiresAt: new Date(first.expiresAt), now }),
      secondRepository.putIfAbsent({ key, value: other, expiresAt: new Date(other.expiresAt), now }),
    ]);
    expect(concurrent[0]).toEqual(concurrent[1]);
    expect(await repository.find({ key, now })).toEqual(concurrent[0]);

    const expiredKey = `${key.slice(0, -1)}b`;
    const expired = { ...first, expiresAt: new Date(now.getTime() - 1000).toISOString() };
    await repository.putIfAbsent({ key: expiredKey, value: expired, expiresAt: new Date(expired.expiresAt), now: new Date(now.getTime() - 3600_000) });
    const renewed = { ...other, expiresAt: new Date(now.getTime() + 7200_000).toISOString() };
    expect(await repository.putIfAbsent({ key: expiredKey, value: renewed, expiresAt: new Date(renewed.expiresAt), now })).toEqual(renewed);
    expect(await repository.find({ key: expiredKey, now })).toEqual(renewed);
    const indexes = await connection.collection('invoice_sync_offline_credentials').indexes();
    expect(indexes).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'invoice_sync_offline_credential_context_unique', unique: true, key: { key: 1 } }),
      expect.objectContaining({ name: 'invoice_sync_offline_credential_expiry', expireAfterSeconds: 0, key: { expiresAt: 1 } }),
    ]));
  } finally {
    await connection.collection('invoice_sync_offline_credentials').deleteMany({ key: { $in: [key, `${key.slice(0, -1)}b`] } });
  }
});

it('returns a temporary 503 without signing when Mongo storage is unavailable', async () => {
  const connectUnavailable = async () => {
    const connection = mongoose.createConnection('mongodb://127.0.0.1:1/invoices_test', { serverSelectionTimeoutMS: 200, connectTimeoutMS: 200 });
    try { return await connection.asPromise(); }
    catch (error) { await connection.close().catch(() => undefined); throw error; }
  };
  const signer = { sign: vi.fn(async () => 'must-not-be-issued') };
  const issuer = createOfflineCredentialIssuer({
    authorization: { authorize: async () => ({ roles: ['DRIVER' as const], policyVersion: '1', contextRevision: '1' }) },
    assignments: { readOwnActive: async input => ({ ...input, driverId: 'e'.repeat(24), subject: 'driver-subject', assignmentVersion: 1,
      vehicleVersion: 1, driverVersion: 1, vehiclePlate: null }) },
    signer, idempotency: createMongoOfflineCredentialIdempotencyRepository(connectUnavailable), clock: { now: () => new Date('2026-11-29T12:00:00.000Z') },
  });
  let failure: unknown;
  try {
    await issuer.issue({ subject: 'driver-subject', username: null, name: null, email: null, roles: ['DRIVER'], permissions: [] }, {
      thirdPartyId: 'f'.repeat(24), assignments: [{ assignmentId: 'a'.repeat(24), vehicleId: 'b'.repeat(24) }], ttlHours: 8,
    });
  } catch (error) { failure = error; }
  const response = offlineCredentialFailureResponse(failure);
  expect(response.status).toBe(503);
  await expect(response.json()).resolves.toEqual({ error: { code: 'STORAGE_UNAVAILABLE', message: 'El servicio de credencial offline no está disponible temporalmente.' } });
  expect(signer.sign).not.toHaveBeenCalled();
});
