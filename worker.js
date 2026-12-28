/**
 * Yodla — share-link store (Cloudflare Worker + Durable Object)
 *
 * The static app is still served straight from the assets handler; this Worker
 * only answers two tiny API routes:
 *   POST /api/share          body = the compressed share code ("zH4sIA…")
 *                            -> { "id": "k7m2xq" }
 *   GET  /api/share/<id>     -> the stored code (404 if unknown)
 *
 * The set itself is compressed + encoded in the browser (js/share.js); the
 * server only stores an opaque short string.
 */

import { DurableObject } from 'cloudflare:workers';

const ID_LEN = 6;
const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const MAX_BYTES = 60000;

function newId() {
  const bytes = new Uint8Array(ID_LEN);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

export class ShareStore extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const id = url.searchParams.get('id');
    if (!id) return new Response('bad', { status: 400 });

    if (request.method === 'POST') {
      const body = await request.text();
      await this.ctx.storage.put('s:' + id, body);
      return new Response('ok');
    }

    const value = await this.ctx.storage.get('s:' + id);
    return value
      ? new Response(value, { headers: { 'content-type': 'text/plain; charset=utf-8' } })
      : new Response('missing', { status: 404 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const stub = env.SHARE.get(env.SHARE.idFromName('global'));

    if (url.pathname === '/api/share') {
      if (request.method !== 'POST') return new Response('method not allowed', { status: 405 });
      const code = await request.text();
      if (!code || code.length > MAX_BYTES) return new Response('too big', { status: 413 });

      for (let attempt = 0; attempt < 4; attempt++) {
        const id = newId();
        const exists = await stub.fetch(`https://share/get?id=${id}`);
        if (exists.status === 200) continue;
        const saved = await stub.fetch(`https://share/put?id=${id}`, { method: 'POST', body: code });
        if (!saved.ok) return new Response('store failed', { status: 502 });
        return Response.json({ id });
      }
      return new Response('id collision', { status: 500 });
    }

    if (url.pathname.startsWith('/api/share/') && request.method === 'GET') {
      const id = url.pathname.slice('/api/share/'.length);
      if (!/^[a-z0-9]{4,12}$/.test(id)) return new Response('bad id', { status: 400 });
      const stored = await stub.fetch(`https://share/get?id=${id}`);
      if (stored.status !== 200) return new Response('not found', { status: 404 });
      return new Response(await stored.text(), {
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'public, max-age=31536000, immutable',
        },
      });
    }

    return env.ASSETS.fetch(request);
  },
};
