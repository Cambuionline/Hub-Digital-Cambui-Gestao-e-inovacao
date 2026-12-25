export function isAllowedAction<T extends string>(value:unknown,allowed:readonly T[]):value is T{
 return typeof value==='string'&&(allowed as readonly string[]).includes(value);
}
export function isDocumentId(value:unknown,min=1,max=150):value is string{
 return typeof value==='string'&&value.length>=min&&value.length<=max&&/^[A-Za-z0-9_-]+$/.test(value);
}
