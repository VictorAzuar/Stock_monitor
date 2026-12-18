import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../worker/src/http.js';
import {Guests,hash} from '../worker/src/guests.js';
import {Fault,failure} from '../worker/src/core.js';
const origin='https://victorazuar.github.io',env={APP_ACCESS_TOKEN:'owner-secret-'.repeat(4),ALLOWED_ORIGIN:origin};
function fixture(){
  const data=new Map(),guests=new Guests({get:k=>structuredClone(data.get(k)),put:(k,v)=>data.set(k,structuredClone(v))});
  let calls=0;
  const run=async()=>({data:++calls});
  const manage=async args=>{try{return {data:await guests.command(args)}}catch(e){return {error:failure(e),status:e instanceof Fault?e.status:500}}};
  const req=(path,token=env.APP_ACCESS_TOKEN,body,extra={})=>handle(new Request('https://worker.example/v1/'+path,{
    method:body?'POST':'GET',headers:{Origin:origin,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined
  }),env,run,manage);
  return {req,data,guests,calls:()=>calls};
}
test('owner-only invite registry, disabled by default, hashed individual access and immediate revocation',async()=>{
  const {req,data,calls}=fixture();
  const created=(await (await req('invites',undefined,{action:'create',name:'Ana'})).json()).data;
  assert.equal(created.enabled,false);assert.equal(created.users.length,1);
  assert.match(created.code,/^guest_[a-f0-9]{64}$/);
  assert.equal(created.users[0].id,await hash(created.code));
  assert.ok(!JSON.stringify([...data]).includes(created.code));
  assert.equal((await req('diagnostics',created.code)).status,403);
  assert.equal(calls(),0);
  assert.equal((await req('invites',created.code)).status,403);
  assert.equal((await req('invites',undefined,{action:'enable'})).status,400);
  assert.equal((await req('invites',undefined,{action:'enable',confirm:true})).status,200);
  assert.equal((await req('diagnostics',created.code)).status,200);
  assert.equal((await req('access',created.code)).status,200);
  const login=await req('session',created.code,{},{});assert.equal(login.status,200);
  const cookie=login.headers.get('Set-Cookie').split(';')[0];
  assert.ok(!cookie.includes(created.code));assert.match(login.headers.get('Set-Cookie'),/HttpOnly/);
  assert.equal((await req('diagnostics',null,undefined,{Cookie:cookie})).status,200);
  assert.equal((await req('invites',null,undefined,{Cookie:cookie})).status,403);
  assert.equal((await req('invites',created.code,{action:'create',name:'Evil'})).status,403);
  assert.equal((await req('diagnostics',created.code,undefined,{Origin:'https://other.invalid'})).status,403);
  assert.equal((await req('diagnostics',created.code,undefined,{Origin:''})).status,401);
  assert.equal((await req('invites',undefined,{action:'revoke',id:created.users[0].id})).status,200);
  assert.equal((await req('diagnostics',created.code)).status,401);
  assert.equal((await req('diagnostics',null,undefined,{Cookie:cookie})).status,401);
  assert.equal((await req('diagnostics')).status,200);
});
test('guest rate limits, registry cap and global kill switch do not affect owner',async()=>{
  const {req,guests}=fixture();
  const {code,users}=await guests.command({action:'create',name:'Uno'});
  await guests.command({action:'enable'});
  for(let i=0;i<40;i++)await guests.command({action:'authorize',id:users[0].id,charge:true});
  await assert.rejects(guests.command({action:'authorize',id:users[0].id,charge:true}),{code:'GUEST_QUOTA'});
  assert.equal((await req('diagnostics')).status,200);
  await guests.command({action:'disable'});
  assert.equal((await req('session',code,{})).status,403);
  for(let i=1;i<20;i++)await guests.command({action:'create',name:'Invitado '+i});
  await assert.rejects(guests.command({action:'create',name:'Exceso'}),{code:'GUEST_LIMIT'});
});
