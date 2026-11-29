import type { Connection } from 'mongoose';
import { OfflineCredentialError, type OfflineCredentialIdempotencyPort, type OfflineCredentialResult } from '../../application/offline-credential';

const collectionName = 'invoice_sync_offline_credentials';
type StoredCredential = { key: string; value: OfflineCredentialResult; expiresAt: Date; createdAt: Date };

function decode(value: unknown): OfflineCredentialResult | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Partial<StoredCredential>;
  const result = row.value;
  if (!result || typeof result.credential !== 'string' || typeof result.expiresAt !== 'string' || typeof result.subject !== 'string'
    || typeof result.thirdPartyId !== 'string' || !Array.isArray(result.assignmentIds)
    || !result.assignmentIds.every(id => typeof id === 'string')) return null;
  return result;
}

export function createMongoOfflineCredentialIdempotencyRepository(connect: () => Promise<Connection>): OfflineCredentialIdempotencyPort {
  const ready = new WeakSet<Connection>();
  async function records() {
    const connection = await connect();
    if (!ready.has(connection)) {
      const collection = connection.collection<StoredCredential>(collectionName);
      await Promise.all([
        collection.createIndex({ key: 1 }, { unique: true, name: 'invoice_sync_offline_credential_context_unique' }),
        collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'invoice_sync_offline_credential_expiry' }),
      ]);
      ready.add(connection);
    }
    return connection.collection<StoredCredential>(collectionName);
  }

  return {
    async find(input) {
      const row = await (await records()).findOne({ key: input.key, expiresAt: { $gt: input.now } });
      if (!row) return null;
      const result = decode(row);
      if (!result || result.expiresAt !== row.expiresAt.toISOString()) throw new OfflineCredentialError('STORAGE_UNAVAILABLE');
      return result;
    },

    async putIfAbsent(input) {
      const collection = await records();
      const row: StoredCredential = { key: input.key, value: input.value, expiresAt: input.expiresAt, createdAt: input.now };
      try {
        await collection.insertOne(row);
        return input.value;
      } catch (error) {
        if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 11000) throw new OfflineCredentialError('STORAGE_UNAVAILABLE');
      }

      const replaced = await collection.updateOne({ key: input.key, expiresAt: { $lte: input.now } },
        { $set: { value: input.value, expiresAt: input.expiresAt, createdAt: input.now } });
      if (replaced.modifiedCount === 1) return input.value;

      const winner = await collection.findOne({ key: input.key, expiresAt: { $gt: input.now } });
      const result = decode(winner);
      if (!result || result.expiresAt !== winner?.expiresAt.toISOString()) throw new OfflineCredentialError('STORAGE_UNAVAILABLE');
      return result;
    },
  };
}
