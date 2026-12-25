/** Require both the signed token and the current Auth record to grant administration. */
export function hasCurrentAdminClaim(token:Record<string,unknown>,current:Record<string,unknown>|undefined){
 return token.admin===true&&current?.admin===true;
}
