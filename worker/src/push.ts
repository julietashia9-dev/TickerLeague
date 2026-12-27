/** Web push, with the browser standards' own signing and encryption. */
const te = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
export interface VapidKeys {
  /** Raw public key and private JWK, as made by scripts/keys.ts. */
  publicKey: string;
  privateJwk: string;
  contact: string;
}

async function hkdf(salt: Uint8Array, key: Uint8Array, info: Uint8Array, length: number) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, k, length * 8),
  );
}

/** Encrypts for one browser (RFC 8291). */
export async function encrypt(sub: Subscription, text: string): Promise<Uint8Array> {
  const theirs = unb64(sub.keys.p256dh);
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const ours = new Uint8Array((await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer);
  const their = await crypto.subtle.importKey("raw", theirs as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: their } as never, pair.privateKey, 256));
  const ikm = await hkdf(unb64(sub.keys.auth), shared, join(te.encode("WebPush: info\0"), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek as BufferSource, "AES-GCM", false, ["encrypt"]);
  const body = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, key, join(te.encode(text), new Uint8Array([2])) as BufferSource),
  );
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, body);
}

/** Returns false when the browser has dropped the subscription. */
export async function sendPush(sub: Subscription, message: object, vapid: VapidKeys): Promise<boolean> {
  const claims = { aud: new URL(sub.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43_200, sub: vapid.contact };
  const head = `${b64(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })))}.${b64(te.encode(JSON.stringify(claims)))}`;
  const key = await crypto.subtle.importKey("jwk", JSON.parse(vapid.privateJwk), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(head)));
  const r = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      authorization: `vapid t=${head}.${sig}, k=${vapid.publicKey}`,
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      ttl: "86400",
    },
    body: (await encrypt(sub, JSON.stringify(message))) as BodyInit,
  });
  return r.status !== 404 && r.status !== 410;
}
