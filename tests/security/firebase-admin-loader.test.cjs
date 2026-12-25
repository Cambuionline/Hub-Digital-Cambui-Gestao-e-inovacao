const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {generateKeyPairSync,sign,verify}=require('node:crypto');
const {createRequire}=require('node:module');

test('Firebase Admin Auth loads with strict CommonJS interop',()=>{
  assert.equal(typeof require('firebase-admin/auth').getAuth,'function');
});

test('JWKS resolves and verifies an RSA signature',async()=>{
  const fromAdmin=createRequire(require.resolve('firebase-admin/auth'));
  const jwksClient=fromAdmin('jwks-rsa');
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const jwk={...publicKey.export({format:'jwk'}),kid:'synthetic-test',alg:'RS256',use:'sig'};
  const server=createServer((req,res)=>{
    res.writeHead(200,{'content-type':'application/json'});
    res.end(JSON.stringify({keys:[jwk]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const client=jwksClient({jwksUri:'http://127.0.0.1:'+server.address().port+'/keys'});
    const key=await client.getSigningKey('synthetic-test');
    const message=Buffer.from('synthetic verification');
    assert.equal(verify('RSA-SHA256',message,key.getPublicKey(),sign('RSA-SHA256',message,privateKey)),true);
  }finally{await new Promise((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
});
