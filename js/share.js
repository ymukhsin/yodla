/**
 * Yodla — Share links (no backend)
 *
 * A set is packed into {v, t, d, a, b, c} JSON, gzip-compressed with the native
 * CompressionStream when available (fallback: plain), then base64url-encoded into
 * the URL hash:   https://yodlapro.uz/#s=z<base64url>
 *
 * The hash never reaches the server, and the receiver's app decodes it locally
 * and asks before importing. Nothing but the words (and star flags) travels —
 * no progress, no settings.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();
const LANGS = ['ko', 'uz', 'en'];

function b64urlEncode(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str) {
  const pad = str.length % 4 ? '='.repeat(4 - (str.length % 4)) : '';
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function gzip(bytes) {
  const cs = new CompressionStream('gzip');
  const writer = cs.writable.getWriter();
  writer.write(bytes);
  writer.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

async function gunzip(bytes) {
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  const done = new Response(ds.readable).arrayBuffer();
  await writer.write(bytes).catch(() => {});
  await writer.close().catch(() => {});
  return new Uint8Array(await done);
}

/**
 * Encodes a set into the short share code used after "#s=".
 * @param {{title: string, description?: string, langA?: string, langB?: string, cards: Array<{ko: string, uz: string, starred?: boolean}>}} set
 * @returns {Promise<string>}
 */
export async function encodeShare(set) {
  const payload = {
    v: 1,
    t: String(set.title || 'Shared set').slice(0, 120),
    d: String(set.description || '').slice(0, 300),
    a: LANGS.includes(set.langA) ? set.langA : 'ko',
    b: LANGS.includes(set.langB) ? set.langB : 'uz',
    c: (set.cards || []).map((c) => (c.starred ? [c.ko, c.uz, 1] : [c.ko, c.uz])),
  };
  const bytes = enc.encode(JSON.stringify(payload));
  if (typeof CompressionStream === 'function') {
    try {
      return 'z' + b64urlEncode(await gzip(bytes));
    } catch {
      /* fall through to plain */
    }
  }
  return 'j' + b64urlEncode(bytes);
}

/**
 * Decodes a "#s=" code. Returns null when the payload is missing or malformed.
 * @param {string} code
 */
export async function decodeShare(code) {
  if (!code || typeof code !== 'string') return null;
  try {
    const mode = code[0];
    let bytes;
    if (mode === 'z') {
      if (typeof DecompressionStream !== 'function') return null;
      bytes = b64urlDecode(code.slice(1));
      if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) return null; // not gzip
      bytes = await gunzip(bytes);
    } else if (mode === 'j') {
      bytes = b64urlDecode(code.slice(1));
    } else {
      return null;
    }
    const p = JSON.parse(dec.decode(bytes));
    if (!p || p.v !== 1 || !Array.isArray(p.c)) return null;
    const cards = p.c
      .filter((a) => Array.isArray(a) && a[0] && a[1])
      .map((a) => ({
        ko: String(a[0]).slice(0, 200),
        uz: String(a[1]).slice(0, 200),
        starred: Boolean(a[2]),
      }));
    if (cards.length === 0) return null;
    const langA = LANGS.includes(p.a) ? p.a : 'ko';
    let langB = LANGS.includes(p.b) ? p.b : 'uz';
    if (langB === langA) langB = langA === 'uz' ? 'ko' : 'uz';
    return {
      title: String(p.t || 'Shared set').slice(0, 120),
      description: String(p.d || '').slice(0, 300),
      langA,
      langB,
      cards,
    };
  } catch {
    return null;
  }
}

/** Full share URL for the current deployment. */
export async function buildShareUrl(set) {
  const code = await encodeShare(set);
  return `${location.origin}${location.pathname}#s=${code}`;
}
