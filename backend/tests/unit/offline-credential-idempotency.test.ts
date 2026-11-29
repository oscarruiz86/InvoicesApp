import { describe, expect, it, vi } from 'vitest';
import type { Connection } from 'mongoose';
import { createMongoOfflineCredentialIdempotencyRepository } from '@/modules/invoice-sync/infrastructure/mongodb/offline-credential-idempotency-repository';

type Row = { key: string; value: { credential: string; expiresAt: string; subject: string; thirdPartyId: string; assignmentIds: readonly string[] }; expiresAt: Date; createdAt: Date };

function repositoryPair() {
  const rows = new Map<string, Row>();
  const collection = {
    createIndex: vi.fn(async () => 'index'),
    findOne: vi.fn(async (query: { key: string; expiresAt?: { $gt?: Date } }) => {
      const row = rows.get(query.key);
      return row && (!query.expiresAt?.$gt || row.expiresAt > query.expiresAt.$gt) ? row : null;
    }),
    insertOne: vi.fn(async (row: Row) => {
      if (rows.has(row.key)) throw Object.assign(new Error('duplicate'), { code: 11000 });
      rows.set(row.key, row);
      return { acknowledged: true };
    }),
    updateOne: vi.fn(async (query: { key: string; expiresAt: { $lte: Date } }, update: { $set: Omit<Row, 'key'> }) => {
      const current = rows.get(query.key);
      if (!current || current.expiresAt > query.expiresAt.$lte) return { modifiedCount: 0 };
      rows.set(query.key, { key: query.key, ...update.$set });
      return { modifiedCount: 1 };
    }),
  };
  const connection = { collection: () => collection } as unknown as Connection;
  const connect = async () => connection;
  return { repositoryA: createMongoOfflineCredentialIdempotencyRepository(connect), repositoryB: createMongoOfflineCredentialIdempotencyRepository(connect), collection };
}

describe('Mongo offline credential idempotency repository', () => {
  it('returns one winner to concurrent writers from separate repository instances', async () => {
    const { repositoryA, repositoryB } = repositoryPair();
    const now = new Date('2026-11-29T12:00:00.000Z');
    const value = { credential: 'credential-a', expiresAt: new Date(now.getTime() + 60_000).toISOString(), subject: 'subject', thirdPartyId: 'third-party', assignmentIds: ['assignment'] };
    const alternate = { ...value, credential: 'credential-b' };
    const results = await Promise.all([
      repositoryA.putIfAbsent({ key: 'context-hash', value, expiresAt: new Date(value.expiresAt), now }),
      repositoryB.putIfAbsent({ key: 'context-hash', value: alternate, expiresAt: new Date(alternate.expiresAt), now }),
    ]);
    expect(results[0]).toEqual(results[1]);
    expect(await repositoryA.find({ key: 'context-hash', now })).toEqual(results[0]);
  });

  it('replaces expired rows and leaves TTL/unique indexes configured', async () => {
    const { repositoryA, collection } = repositoryPair();
    const now = new Date('2026-11-29T12:00:00.000Z');
    const expired = { credential: 'old', expiresAt: new Date(now.getTime() - 1000).toISOString(), subject: 's', thirdPartyId: 't', assignmentIds: ['a'] };
    const current = { ...expired, credential: 'new', expiresAt: new Date(now.getTime() + 60_000).toISOString() };
    await repositoryA.putIfAbsent({ key: 'context-hash', value: expired, expiresAt: new Date(expired.expiresAt), now: new Date(now.getTime() - 60_000) });
    expect(await repositoryA.find({ key: 'context-hash', now })).toBeNull();
    expect(await repositoryA.putIfAbsent({ key: 'context-hash', value: current, expiresAt: new Date(current.expiresAt), now })).toEqual(current);
    expect(collection.createIndex).toHaveBeenCalledWith({ key: 1 }, expect.objectContaining({ unique: true }));
    expect(collection.createIndex).toHaveBeenCalledWith({ expiresAt: 1 }, expect.objectContaining({ expireAfterSeconds: 0 }));
  });
});
