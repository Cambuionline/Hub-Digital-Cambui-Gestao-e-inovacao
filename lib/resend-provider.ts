/** Keep the provider boundary injectable for local contract tests. */
export function sendResendMessage(input:{apiKey:string;from:string;id:string;to:string;subject:string;text:string},transport:typeof fetch=fetch){
 return transport('https://api.resend.com/emails',{method:'POST',
  headers:{Authorization:'Bearer '+input.apiKey,'Content-Type':'application/json','Idempotency-Key':input.id},
  body:JSON.stringify({from:input.from,to:[input.to],subject:input.subject,text:input.text})});
}
