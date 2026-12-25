/** A deleted or blocked application profile must remain inaccessible even if Auth is re-enabled. */
export function accountProfileUsable(profile:Record<string,unknown>|null|undefined){
 return accountProfileRestriction(profile)===null;
}
export function accountProfileRestriction(profile:Record<string,unknown>|null|undefined):'profile-deleted'|'profile-disabled'|null{
 if(profile?.status==='deleted')return 'profile-deleted';
 if(profile?.disabled===true)return 'profile-disabled';
 return null;
}
