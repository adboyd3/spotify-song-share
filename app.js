import {
  REDIRECT_URI, validClientId, decodeConfig, makeVerifier, codeChallenge,
  buildAuthorizeUrl, parseCallback, exchangeCode, buildShortcutsUrl, isIPhone,
} from "./lib.js";
import { paintGradient } from "./bg.js";

// sessionStorage: one sign-in attempt. localStorage: survives Safari reloading the tab
// while the user is away installing shortcuts; cleared after a successful hand-off.
const S = sessionStorage;
const L = localStorage;
const main = document.querySelector("main");
const field = (name) => document.querySelectorAll(`[data-field="${name}"]`);

function setState(state) {
  main.dataset.state = state;
  for (const el of document.querySelectorAll("[data-show]")) {
    el.hidden = !el.dataset.show.split(" ").includes(state);
  }
}

function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function markDone(el) {
  const step = el.closest(".step");
  if (!step) return;
  step.classList.add("done");
  const prev = step.previousElementSibling; // reaching a later step implies the earlier one is done
  if (prev && step.dataset.step === "3") prev.classList.add("done");
}

function randomState() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function startSignIn(clientId, mode) {
  const verifier = await makeVerifier();
  const state = randomState();
  S.setItem("sss_verifier", verifier);
  S.setItem("sss_state", state);
  S.setItem("sss_mode", mode);
  L.setItem("sss_client_id", clientId);
  location.href = buildAuthorizeUrl({ clientId, challenge: await codeChallenge(verifier), state });
}

function initIndex() {
  const params = new URLSearchParams(location.search);
  const renewId = params.get("renew") === "1" ? validClientId(params.get("client_id")) : null;
  const fromLink = decodeConfig(location.hash);
  const onIPhone = isIPhone(navigator.userAgent);
  if (fromLink) {
    if (onIPhone) L.setItem("sss_config", JSON.stringify(fromLink));
    else L.removeItem("sss_config"); // only an iPhone visit needs it for the Spotify round trip
    history.replaceState(null, "", location.pathname + location.search);
  }
  let config = fromLink;
  if (!config && !renewId) {
    try { config = JSON.parse(L.getItem("sss_config") || "null"); } catch { config = null; }
  }

  for (const el of field("redirect")) el.textContent = REDIRECT_URI;
  for (const el of document.querySelectorAll("[data-mark-done]")) el.addEventListener("click", () => markDone(el));
  for (const btn of document.querySelectorAll("[data-copy], [data-copy-text]")) {
    btn.addEventListener("click", async () => {
      const text = btn.dataset.copyText ?? REDIRECT_URI;
      try { await navigator.clipboard.writeText(text); btn.textContent = "Copied"; } catch { btn.textContent = "Select and copy"; }
      setTimeout(() => { btn.textContent = "Copy"; }, 2000);
    });
  }

  if (renewId) {
    setState(onIPhone ? "renew" : "not-iphone");
    if (!onIPhone) for (const el of document.querySelectorAll('[data-show="setup not-iphone"]')) el.hidden = true;
    document.querySelector('[data-action="sign-in-renew"]').addEventListener("click", () => startSignIn(renewId, "renew"));
    return;
  }
  if (!config) { setState("need-link"); return; }

  for (const el of field("greeting")) el.textContent = `Hi ${config.name}`;
  setState(onIPhone ? "setup" : "not-iphone");

  const input = document.getElementById("client-id");
  const err = field("client-id-error")[0];
  const btn = document.querySelector('[data-action="sign-in-setup"]');
  const check = () => {
    const id = validClientId(input.value);
    btn.disabled = !id || !onIPhone;
    err.hidden = !input.value.trim() || !!id;
    input.setAttribute("aria-invalid", String(!err.hidden));
    if (id) markDone(input);
    return id;
  };
  input.value = L.getItem("sss_client_id") || "";
  input.addEventListener("input", check);
  check();
  if (!onIPhone) btn.hidden = true;
  btn.addEventListener("click", () => { const id = check(); if (id) startSignIn(id, "setup"); });
}

async function initCallback() {
  const mode = S.getItem("sss_mode");
  const clientId = L.getItem("sss_client_id");
  const hasConfig = !!L.getItem("sss_config");
  // Renewing, or the first setup already finished (config gone): send them to the renew page.
  const back = clientId && (mode === "renew" || !hasConfig) ? `../?client_id=${clientId}&renew=1` : "../";
  for (const el of field("start-again")) el.href = back;

  const cb = parseCallback(location.search);
  history.replaceState(null, "", location.pathname); // keep the code out of history
  // Safari often reloads this tab when you come back from Shortcuts; the code is gone by then.
  if (cb.error === "missing_code" && S.getItem("sss_handed_off")) { setState("done"); return; }
  if (cb.error === "access_denied") { setState("cancelled"); return; }
  if (cb.error) { for (const el of field("error-code")) el.textContent = cb.error; setState("error"); return; }

  const verifier = S.getItem("sss_verifier");
  if (!verifier || !clientId || cb.state !== S.getItem("sss_state")) { setState("expired"); return; }
  if (mode === "setup" && !hasConfig) { setState("expired"); return; } // check before spending the code

  const result = await exchangeCode({ clientId, code: cb.code, verifier });
  if (result.error) { for (const el of field("error-code")) el.textContent = result.error; setState("error"); return; }

  const payload = { client_id: clientId, refresh_token: result.refresh_token, authorized_at: localDate() };
  if (mode === "setup") {
    let cfg = null;
    try { cfg = JSON.parse(L.getItem("sss_config") || "null"); } catch { cfg = null; }
    if (!cfg) { setState("expired"); return; }
    payload.send_to = cfg.send_to;
    payload.squigly_key = cfg.squigly_key;
  }
  for (const k of ["sss_verifier", "sss_state", "sss_mode"]) S.removeItem(k);
  L.removeItem("sss_config");
  S.setItem("sss_handed_off", "1");

  const url = buildShortcutsUrl(payload);
  for (const el of field("handoff-link")) el.href = url;
  setState("handing-off");
  location.href = url;
}

const bg = document.querySelector("canvas.bg");
if (bg) paintGradient(bg, { seed: 8 });

if (document.body.dataset.page === "callback") initCallback();
else initIndex();
