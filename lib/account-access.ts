/** A deleted or blocked application profile must remain inaccessible even if Auth is re-enabled. */
export function accountProfileUsable(profile:Record<string,unknown>|null|undefined){
 return !profile||(profile.status!=='deleted'&&profile.disabled!==true);
}
