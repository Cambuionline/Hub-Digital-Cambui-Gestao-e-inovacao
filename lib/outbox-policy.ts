export function canRetryOutbox(status:unknown,attempts:unknown){return status==='failed'&&typeof attempts==='number'&&Number.isSafeInteger(attempts)&&attempts>0&&attempts<3;}
export function providerFailureStatus(httpStatus:number):'failed'|'unknown'{return httpStatus>=400&&httpStatus<500&&httpStatus!==408&&httpStatus!==409?'failed':'unknown';}
