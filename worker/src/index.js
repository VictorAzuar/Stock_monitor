import { DurableObject } from 'cloudflare:workers';
import { handle } from './http.js';
import { Gateway } from './gateway.js';
import { failure, Fault } from './core.js';
import { serve } from './service.js';

export class MarketGate extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.api = new Gateway(env, ctx.storage.kv);
  }
  async execute(args) {
    try { return { data: await serve(this.api, args) }; }
    catch (e) { return { error: failure(e), status: e instanceof Fault ? e.status : 500 }; }
  }
}

export default {
  fetch(request, env) {
    return handle(request, env, args => env.GATE.getByName('personal').execute(args));
  }
};
