import { Fault, now } from './core.js';

const key='guest-access-v1';
export const guestCode=/^guest_[a-f0-9]{64}$/;
export const guestId=/^[a-f0-9]{64}$/;
export const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
const randomCode=()=> 'guest_'+Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');

// Only called from the authenticated Worker. A single SQLite-backed DO owns
// the bounded registry and counters; synchronous writes prevent races.
export class Guests {
  constructor(kv) { this.kv=kv; }
  state() { return this.kv.get(key)||{enabled:false,users:[]}; }
  list(state=this.state()) { return {enabled:state.enabled,users:state.users.map(({id,name,created})=>({id,name,created}))}; }
  async command(input) {
    const {action,id}=input;
    if(action==='create') {
      const name=typeof input.name==='string'?input.name.trim():'';
      if(!name||name.length>60||/[\x00-\x1f\x7f]/.test(name))throw new Fault('PARAMETERS');
      const code=randomCode(), digest=await hash(code);
      const state=this.state();
      if(state.users.length>=20)throw new Fault('GUEST_LIMIT',409);
      state.users.push({id:digest,name,created:now(),usage:{}});
      this.kv.put(key,state);
      return {...this.list(state),code};
    }
    const state=this.state();
    if(action==='list')return this.list(state);
    if(action==='enable'||action==='disable') {
      state.enabled=action==='enable';this.kv.put(key,state);return this.list(state);
    }
    if(action==='revoke') {
      if(!guestId.test(id))throw new Fault('PARAMETERS');
      state.users=state.users.filter(u=>u.id!==id);this.kv.put(key,state);return this.list(state);
    }
    if(action!=='authorize'||!guestId.test(id))throw new Fault('AUTH',401);
    const user=state.users.find(u=>u.id===id);
    if(!user)throw new Fault('AUTH',401);
    if(!state.enabled)throw new Fault('GUEST_DISABLED',403);
    if(input.charge) {
      const current=now(), usage=user.usage;
      for(const [seconds,limit] of [[60,40],[86400,400]]) {
        const bucket=Math.floor(current/seconds);
        if(usage[seconds]?.bucket!==bucket)usage[seconds]={bucket,count:0};
        if(usage[seconds].count>=limit)throw new Fault('GUEST_QUOTA',429,null,seconds-current%seconds);
      }
      for(const seconds of [60,86400])usage[seconds].count++;
      this.kv.put(key,state);
    }
    return true;
  }
}
