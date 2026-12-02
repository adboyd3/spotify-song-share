// Pure logic for the setup and callback pages. No DOM access here.

export const REDIRECT_URI = "https://adboyd3.github.io/spotify-song-share/callback/";
const TOKEN_URL = "https://accounts.spotify.com/api/token";
const SCOPE = "user-read-currently-playing user-read-playback-state";
const CONFIG_KEYS = ["name", "send_to", "squigly_key"];

export function validClientId(s) {
  if (typeof s !== "string") return null;
  const id = s.trim().toLowerCase();
  return /^[0-9a-f]{32}$/.test(id) ? id : null;
}

function toBase64url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64url(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function encodeConfig(cfg) {
  return toBase64url(new TextEncoder().encode(JSON.stringify(cfg)));
}

export function decodeConfig(fragment) {
  if (typeof fragment !== "string") return null;
  const m = fragment.replace(/^#/, "").match(/(?:^|&)c=([^&]+)/);
  if (!m) return null;
  try {
    const cfg = JSON.parse(new TextDecoder().decode(fromBase64url(m[1])));
    if (!cfg || typeof cfg !== "object") return null;
    for (const k of CONFIG_KEYS) if (typeof cfg[k] !== "string" || !cfg[k]) return null;
    // "from" (who gets the songs) is optional; links made before it existed mean Alex.
    const from = typeof cfg.from === "string" ? cfg.from.trim() : "";
    return { ...Object.fromEntries(CONFIG_KEYS.map((k) => [k, cfg[k]])), from: from && from.length <= 40 ? from : "Alex" };
  } catch {
    return null;
  }
}

export async function makeVerifier() {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  const bytes = crypto.getRandomValues(new Uint8Array(64));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export async function codeChallenge(verifier) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return toBase64url(new Uint8Array(digest));
}

export function buildAuthorizeUrl({ clientId, challenge, state }) {
  const p = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SCOPE,
    code_challenge_method: "S256",
    code_challenge: challenge,
    state,
    redirect_uri: REDIRECT_URI,
  });
  return "https://accounts.spotify.com/authorize?" + p.toString();
}

export function parseCallback(search) {
  const p = new URLSearchParams(search || "");
  if (p.get("error")) return { error: p.get("error") };
  if (!p.get("code")) return { error: "missing_code" };
  return { code: p.get("code"), state: p.get("state") };
}

export async function exchangeCode({ clientId, code, verifier, fetchFn = fetch }) {
  let res;
  try {
    res = await fetchFn(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
        client_id: clientId,
        code_verifier: verifier,
      }),
    });
  } catch {
    return { error: "network" };
  }
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON reply */ }
  if (!res.ok) return { error: data.error || `http_${res.status}` };
  if (!data.refresh_token) return { error: "no_refresh_token" };
  return { refresh_token: data.refresh_token };
}

export function buildShortcutsUrl(payload) {
  return "shortcuts://run-shortcut?name=Current%20Song%20to%20Alex&input=text&text=" + encodeURIComponent(JSON.stringify(payload));
}

export function isIPhone(userAgent) {
  return /\biPhone\b/.test(userAgent || "");
}
