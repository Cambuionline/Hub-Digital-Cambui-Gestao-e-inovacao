/** Pure checks for provisioning an approved organization. Existing data is never overwritten. */
export type ProvisioningInput = {
  organizationId: string;
  ownerUid: unknown;
  ownerVerified: boolean;
  ownerProfileApproved: boolean;
  tenant: Record<string, unknown> | null;
  ownerMembership: Record<string, unknown> | null;
  resumePendingReview?: boolean;
};

export function planTenantProvisioning(input: ProvisioningInput):
  | {ok: true; createTenant: boolean; createOwner: boolean}
  | {ok: false; reason: 'INVALID_OWNER' | 'TENANT_CONFLICT' | 'MEMBERSHIP_CONFLICT'} {
  const {organizationId, ownerUid, ownerVerified, ownerProfileApproved, tenant, ownerMembership} = input;
  if (!/^[A-Za-z0-9_-]{10,150}$/.test(organizationId) ||
      typeof ownerUid !== 'string' || !/^[A-Za-z0-9_-]{1,150}$/.test(ownerUid) ||
      !ownerVerified || !ownerProfileApproved) return {ok:false, reason:'INVALID_OWNER'};
  const resumable=!!(input.resumePendingReview&&tenant?.status==='pending_review'&&ownerMembership&&
    ownerMembership.uid===ownerUid&&ownerMembership.tenantId===organizationId&&ownerMembership.role==='owner'&&ownerMembership.status==='active');
  if (tenant && (tenant.ownerUid !== ownerUid || tenant.organizationId !== organizationId || (tenant.status !== 'active'&&!resumable)))
    return {ok:false, reason:'TENANT_CONFLICT'};
  if (ownerMembership && (ownerMembership.uid !== ownerUid || ownerMembership.tenantId !== organizationId ||
      ownerMembership.role !== 'owner' || ownerMembership.status !== 'active' || !tenant))
    return {ok:false, reason:'MEMBERSHIP_CONFLICT'};
  return {ok:true, createTenant:!tenant, createOwner:!ownerMembership};
}
