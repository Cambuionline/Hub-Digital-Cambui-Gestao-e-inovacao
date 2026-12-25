export type EnrollmentStatus='registered'|'waitlisted'|'cancelled';
export type EnrollmentCounts={capacity:number|null;registeredCount:number;waitlistCount:number;nextWaitlistSequence:number};
export function enrollmentCounts(data:Record<string,unknown>):EnrollmentCounts|null{
 const capacity=data.capacity??null,registeredCount=data.registeredCount??0,waitlistCount=data.waitlistCount??0,nextWaitlistSequence=data.nextWaitlistSequence??0;
 const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<Number.MAX_SAFE_INTEGER;
 if((capacity!==null&&(!count(capacity)||capacity<1||capacity>10000))||!count(registeredCount)||!count(waitlistCount)||!count(nextWaitlistSequence)||
    (capacity!==null&&registeredCount>capacity)||waitlistCount>nextWaitlistSequence)return null;
 return {capacity,registeredCount,waitlistCount,nextWaitlistSequence};
}
export function planEnrollment(counts:EnrollmentCounts,existing:unknown){
 if(existing==='registered'||existing==='waitlisted')return null;
 if(existing!==undefined&&existing!=='cancelled')return null;
 const waitlisted=counts.capacity!==null&&counts.registeredCount>=counts.capacity;
 if(waitlisted&&counts.nextWaitlistSequence>=Number.MAX_SAFE_INTEGER-1)return null;
 return {status:waitlisted?'waitlisted' as const:'registered' as const,sequence:waitlisted?counts.nextWaitlistSequence+1:null,
  counts:{...counts,registeredCount:counts.registeredCount+(waitlisted?0:1),waitlistCount:counts.waitlistCount+(waitlisted?1:0),nextWaitlistSequence:counts.nextWaitlistSequence+(waitlisted?1:0)}};
}
export function planCancellation(counts:EnrollmentCounts,status:unknown,promote:boolean){
 if(status==='waitlisted'&&counts.waitlistCount>0)return {...counts,waitlistCount:counts.waitlistCount-1};
 if(status==='registered'&&counts.registeredCount>0&&(!promote||counts.waitlistCount>0))
  return {...counts,registeredCount:counts.registeredCount-(promote?0:1),waitlistCount:counts.waitlistCount-(promote?1:0)};
 return null;
}
