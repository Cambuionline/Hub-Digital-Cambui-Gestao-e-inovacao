/** Fase 1: contratos de autorização multiempresa. Sem ativação nas APIs legadas. */
export const TENANT_ROLES=['owner','coordinator','manager','finance','marketing','sales','support','member'] as const;
export type TenantRole=typeof TENANT_ROLES[number];
export const TENANT_PERMISSIONS=['tenant.read','tenant.manage','members.read','members.manage','activities.read','activities.manage','sessions.read','sessions.manage','finance.read','finance.manage','marketing.manage','sales.manage','support.manage','audit.read','connections.read','connections.manage','connections.message'] as const;
export type TenantPermission=typeof TENANT_PERMISSIONS[number];
export type MembershipStatus='active'|'invited'|'suspended'|'revoked';
export type Membership={uid:string;tenantId:string;role:TenantRole;status:MembershipStatus;permissionsOverrides?:Partial<Record<TenantPermission,boolean>>};
export type TenantResource={tenantId:string};
const grants:Record<TenantRole,readonly TenantPermission[]>={
 owner:TENANT_PERMISSIONS,
 coordinator:['tenant.read','members.read','activities.read','activities.manage','sessions.read','sessions.manage','connections.read'],
 manager:['tenant.read','members.read','activities.read','activities.manage','sessions.read','sessions.manage','sales.manage','support.manage','connections.read','connections.manage','connections.message'],
 finance:['tenant.read','activities.read','finance.read','finance.manage'],
 marketing:['tenant.read','activities.read','marketing.manage'],
 sales:['tenant.read','activities.read','sales.manage','sessions.read','connections.read','connections.manage','connections.message'],
 support:['tenant.read','activities.read','sessions.read','support.manage'],
 member:['tenant.read','activities.read','sessions.read'],
};
const safeId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
/** Deny by default: caller must supply server-loaded membership, never client claims. */
export function canAccessTenantResource(input:{actorUid:string;tenantId:string;permission:TenantPermission;membership:Membership|null|undefined;resource?:TenantResource|null}):boolean{
 const {actorUid,tenantId,permission,membership,resource}=input;
 if(!safeId(actorUid)||!safeId(tenantId)||!TENANT_PERMISSIONS.includes(permission)||!membership)return false;
 if(membership.uid!==actorUid||membership.tenantId!==tenantId||membership.status!=='active'||!TENANT_ROLES.includes(membership.role))return false;
 if(resource&&resource.tenantId!==tenantId)return false;
 const override=membership.permissionsOverrides?.[permission];
 return override===undefined?grants[membership.role].includes(permission):override===true;
}
