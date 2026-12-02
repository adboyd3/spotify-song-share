import test from "node:test";
import assert from "node:assert/strict";
import {
  REDIRECT_URI, validClientId, encodeConfig, decodeConfig, makeVerifier, codeChallenge,
  buildAuthorizeUrl, parseCallback, exchangeCode, buildShortcutsUrl, isIPhone,
} from "../lib.js";

const b64url = (s) => Buffer.from(s).toString("base64url");
const cfg = { name: "Ryan", send_to: "+15555550100", squigly_key: "sq_fake_test" };

test("validClientId", () => {
  assert.equal(validClientId(" 0123456789ABCDEF0123456789ABCDEF\n"), "0123456789abcdef0123456789abcdef");
  assert.equal(validClientId("abc"), null);
  assert.equal(validClientId("g".repeat(32)), null);
  assert.equal(validClientId(undefined), null);
});

test("config round trip and rejects", () => {
  assert.deepEqual(decodeConfig("#c=" + encodeConfig(cfg)), { ...cfg, from: "Alex" });
  assert.deepEqual(decodeConfig("c=" + encodeConfig(cfg)), { ...cfg, from: "Alex" });
  assert.equal(decodeConfig("#c=%%%"), null);
  assert.equal(decodeConfig(""), null);
  assert.equal(decodeConfig("#c=" + b64url('{"name":"x"}')), null);
});

test("config encodes non-ASCII names", () => {
  const c = { ...cfg, name: "Zoë", from: "José" };
  assert.deepEqual(decodeConfig("#c=" + encodeConfig(c)), c);
});

test("config sender name: optional, defaults to Alex, trimmed", () => {
  const dec = (c) => decodeConfig("#c=" + encodeConfig(c));
  assert.equal(dec(cfg).from, "Alex");
  assert.equal(dec({ ...cfg, from: "  Sam " }).from, "Sam");
  assert.equal(dec({ ...cfg, from: "" }).from, "Alex");
  assert.equal(dec({ ...cfg, from: 42 }).from, "Alex");
  assert.equal(dec({ ...cfg, from: "x".repeat(41) }).from, "Alex");
});

test("PKCE RFC 7636 vector", async () => {
  assert.equal(await codeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  const v = await makeVerifier();
  assert.equal(v.length, 64);
  assert.match(v, /^[A-Za-z0-9\-._~]+$/);
});

test("authorize URL", () => {
  const u = new URL(buildAuthorizeUrl({ clientId: "a".repeat(32), challenge: "C", state: "S" }));
  assert.equal(u.host, "accounts.spotify.com");
  assert.equal(u.pathname, "/authorize");
  const p = Object.fromEntries(u.searchParams);
  assert.deepEqual(p, {
    response_type: "code", client_id: "a".repeat(32),
    scope: "user-read-currently-playing user-read-playback-state",
    code_challenge_method: "S256", code_challenge: "C", state: "S", redirect_uri: REDIRECT_URI,
  });
  assert.equal(REDIRECT_URI, "https://adboyd3.github.io/spotify-song-share/callback/");
});

test("parseCallback", () => {
  assert.deepEqual(parseCallback("?code=abc&state=s1"), { code: "abc", state: "s1" });
  assert.deepEqual(parseCallback("?error=access_denied&state=s1"), { error: "access_denied" });
  assert.deepEqual(parseCallback(""), { error: "missing_code" });
});

test("exchangeCode", async () => {
  let seen;
  const ok = async (url, init) => { seen = { url, body: String(init.body) }; return new Response(JSON.stringify({ access_token: "x", refresh_token: "r1" }), { status: 200 }); };
  assert.deepEqual(await exchangeCode({ clientId: "a".repeat(32), code: "c", verifier: "v", fetchFn: ok }), { refresh_token: "r1" });
  assert.equal(seen.url, "https://accounts.spotify.com/api/token");
  assert.match(seen.body, /code_verifier=v/);
  assert.match(seen.body, /grant_type=authorization_code/);
  assert.doesNotMatch(seen.body, /client_secret/);
  const bad = async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
  assert.deepEqual(await exchangeCode({ clientId: "a", code: "c", verifier: "v", fetchFn: bad }), { error: "invalid_grant" });
  const boom = async () => { throw new TypeError("offline"); };
  assert.deepEqual(await exchangeCode({ clientId: "a", code: "c", verifier: "v", fetchFn: boom }), { error: "network" });
  const noTok = async () => new Response(JSON.stringify({ access_token: "x" }), { status: 200 });
  assert.deepEqual(await exchangeCode({ clientId: "a", code: "c", verifier: "v", fetchFn: noTok }), { error: "no_refresh_token" });
});

test("shortcuts URL", () => {
  const url = buildShortcutsUrl({ a: "b c&d" });
  const prefix = "shortcuts://run-shortcut?name=Current%20Song%20to%20Alex&input=text&text=";
  assert.ok(url.startsWith(prefix));
  assert.deepEqual(JSON.parse(decodeURIComponent(url.slice(prefix.length))), { a: "b c&d" });
});

test("isIPhone", () => {
  assert.equal(isIPhone("Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1"), true);
  assert.equal(isIPhone("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15"), false);
  assert.equal(isIPhone("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0 Mobile Safari/537.36"), false);
});
