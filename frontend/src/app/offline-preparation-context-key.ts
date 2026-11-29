interface AuthenticationIdentity { readonly status: string; readonly user: { readonly id: string } | null }
interface AuthorizationIdentity { readonly status: string; readonly snapshot: { readonly subject: string; readonly roles: readonly string[]; readonly permissions: readonly string[] } | null }
interface ContextIdentity { readonly status: string; readonly generation: number; readonly activeContext: {
  readonly kind: string; readonly organizationType?: string; readonly organizationId?: string;
  readonly authorization: { readonly subject: string };
} | null }

/** Identifies lifecycle changes that can alter the driver's offline authorization context. */
export function offlinePreparationContextKey(authentication: AuthenticationIdentity, authorization: AuthorizationIdentity, context: ContextIdentity): string | null {
  const active = context.activeContext;
  if (!['authenticated', 'refreshing'].includes(authentication.status) || context.status !== 'ready' || !active
    || authorization.status !== 'ready' || !authorization.snapshot || !authorization.snapshot.roles.includes('DRIVER')) return null;
  const subject = active.authorization.subject;
  const thirdPartyId = active.kind === 'ORGANIZATION' && active.organizationType === 'THIRD_PARTY' ? active.organizationId : null;
  if (!subject || !thirdPartyId || (authentication.user && authentication.user.id !== subject) || authorization.snapshot.subject !== subject) return null;
  return JSON.stringify({ subject, thirdPartyId, generation: context.generation,
    roles: [...authorization.snapshot.roles].sort(), permissions: [...authorization.snapshot.permissions].sort() });
}
