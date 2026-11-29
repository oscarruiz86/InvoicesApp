import { describe, expect, it } from 'vitest';
import { offlinePreparationContextKey } from '@/app/offline-preparation-context-key';

const authentication = { status: 'authenticated', user: { id: 'driver-1' } };
const authorization = { status: 'ready', snapshot: { subject: 'driver-1', roles: ['DRIVER'], permissions: ['invoices:create', 'assignments:read'] } };
const context = { status: 'ready', generation: 4, activeContext: { kind: 'ORGANIZATION', organizationType: 'THIRD_PARTY', organizationId: 'third-party-1', authorization: { subject: 'driver-1' } } };

describe('offline preparation lifecycle key', () => {
  it('does not change for token renewal or equivalent permission refreshes', () => {
    const initial = offlinePreparationContextKey(authentication, authorization, context);
    const renewed = offlinePreparationContextKey({ ...authentication, status: 'refreshing' }, authorization, context);
    const refreshed = offlinePreparationContextKey(authentication, { ...authorization, snapshot: { ...authorization.snapshot, roles: ['DRIVER'], permissions: ['assignments:read', 'invoices:create'] } }, context);
    expect(renewed).toBe(initial);
    expect(refreshed).toBe(initial);
  });

  it('changes when context generation, third party or effective grants change', () => {
    const initial = offlinePreparationContextKey(authentication, authorization, context);
    expect(offlinePreparationContextKey(authentication, authorization, { ...context, generation: 5 })).not.toBe(initial);
    expect(offlinePreparationContextKey(authentication, authorization, { ...context, activeContext: { ...context.activeContext, organizationId: 'third-party-2' } })).not.toBe(initial);
    expect(offlinePreparationContextKey(authentication, { ...authorization, snapshot: { ...authorization.snapshot, permissions: ['assignments:read'] } }, context)).not.toBe(initial);
  });

  it('returns no key when authentication, context or driver authorization is unavailable', () => {
    expect(offlinePreparationContextKey({ ...authentication, status: 'anonymous' }, authorization, context)).toBeNull();
    expect(offlinePreparationContextKey(authentication, authorization, { ...context, status: 'loading' })).toBeNull();
    expect(offlinePreparationContextKey(authentication, { ...authorization, snapshot: { ...authorization.snapshot, roles: ['COMPANY_ADMIN'] } }, context)).toBeNull();
  });
});
