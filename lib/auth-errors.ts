/** Only identity failures are treated as unauthenticated. Infrastructure failures propagate. */
export function isInvalidIdentity(error:unknown):boolean{
 if(!error||typeof error!=='object'||!('code' in error)||typeof error.code!=='string')return false;
 return ['auth/id-token-expired','auth/id-token-revoked','auth/invalid-id-token','auth/argument-error','auth/user-disabled','auth/user-not-found'].includes(error.code);
}
