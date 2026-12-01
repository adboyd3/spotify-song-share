import {
  REDIRECT_URI, validClientId, decodeConfig, makeVerifier, codeChallenge,
  buildAuthorizeUrl, parseCallback, exchangeCode, buildShortcutsUrl, isIPhone,
} from "./lib.js?v=4";
import { paintGradient } from "./bg.js?v=4";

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
  for (const btn of document.querySelectorAll("[data-copy], [data-copy-text]")) {
    btn.addEventListener("click", async () => {
      const text = btn.dataset.copyText ?? REDIRECT_URI;
      try { await navigator.clipboard.writeText(text); btn.textContent = "Copied"; } catch { btn.textContent = "Select and copy"; }
      setTimeout(() => { btn.textContent = "Copy"; }, 2000);
    });
  }

  if (renewId) {
    setState(onIPhone ? "renew" : "not-iphone");
    document.querySelector('[data-action="sign-in-renew"]').addEventListener("click", () => startSignIn(renewId, "renew"));
    return;
  }
  if (!config) { setState("need-link"); return; }

  for (const el of field("greeting")) el.textContent = `Hi ${config.name}`;
  for (const el of field("from")) el.textContent = config.from;
  setState(onIPhone ? "setup" : "not-iphone");

  const input = document.getElementById("client-id");
  const err = field("client-id-error")[0];
  const btn = document.querySelector('[data-action="sign-in-setup"]');
  const check = () => {
    const id = validClientId(input.value);
    btn.disabled = !id || !onIPhone;
    err.hidden = !input.value.trim() || !!id;
    input.setAttribute("aria-invalid", String(!err.hidden));
    return id;
  };
  input.value = L.getItem("sss_client_id") || "";
  input.addEventListener("input", check);
  check();
  if (!onIPhone) btn.hidden = true;
  btn.addEventListener("click", () => { const id = check(); if (id) startSignIn(id, "setup"); });
  initWizard();
}

// One card at a time, sliding sideways, with a nav bar below it (Back, progress, Next). The card has
// a fixed height (CSS); long steps scroll inside it. Remembers the step across trips to Shortcuts and the Spotify dashboard.
function initWizard() {
  const track = document.querySelector(".track");
  if (!track) return;
  const viewport = document.querySelector(".viewport");
  const steps = [...track.children];
  const bar = document.querySelector(".stepbar");
  const back = bar.querySelector('[data-nav="back"]');
  const next = bar.querySelector('[data-nav="next"]');
  // Size the card once: as tall as the tallest step needs (expandable sections closed), but never
  // taller than the screen allows. Steps never change it, so the card and page stay put; only a
  // width change (rotation) re-measures. Opening a section scrolls inside the card.
  let sizedFor = 0;
  const sizeCard = () => {
    const size = `${innerWidth}x${innerHeight}`;
    if (size === sizedFor) return;
    sizedFor = size;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const open = [...track.querySelectorAll("details[open]")];
    open.forEach((d) => { d.open = false; });
    viewport.style.height = "auto";
    const natural = Math.max(...steps.map((s) => {
      const p = s.querySelector(".panel"), cs = getComputedStyle(p);
      return parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + p.querySelector("h2").offsetHeight + p.querySelector(".body").scrollHeight;
    }));
    open.forEach((d) => { d.open = true; });
    // Fill the screen down to the nav bar, which sits 1.25rem above the bottom edge. If the tallest step
    // needs more room than that, it scrolls inside the card.
    const box = viewport.getBoundingClientRect();
    const below = bar.getBoundingClientRect().bottom - box.bottom; // gap + nav bar height
    const room = innerHeight - (box.top + scrollY) - below - 1.25 * rem;
    viewport.style.height = `${Math.round(Math.max(room, 18 * rem))}px`;
  };
  sizeCard();
  // re-fit when the window changes size (rotation, resizing a desktop window)
  let fit = 0;
  addEventListener("resize", () => { cancelAnimationFrame(fit); fit = requestAnimationFrame(sizeCard); });
  const segs = [...field("step-segs")[0].children];
  const label = field("step-label")[0];
  let i = Math.min(Math.max(Number(L.getItem("sss_step")) || 0, 0), steps.length - 1);
  const go = (n, focus) => {
    i = Math.min(Math.max(n, 0), steps.length - 1);
    L.setItem("sss_step", String(i));
    track.style.transform = `translateX(calc(${-i} * (100% + var(--gap))))`;
    steps.forEach((s, k) => { s.inert = k !== i; s.setAttribute("aria-hidden", String(k !== i)); s.classList.toggle("done", k < i); });
    segs.forEach((s, k) => s.classList.toggle("on", k <= i));
    label.textContent = `Step ${i + 1} of ${steps.length}`;
    // hidden buttons keep their slot (visibility), so the progress stays centered
    back.disabled = i === 0;
    next.disabled = i === steps.length - 1;
    // focus the new card's title once the slide ends (or now, if there is no slide); the page never scrolls
    if (focus) {
      const h = steps[i].querySelector("h2");
      const slides = getComputedStyle(track).transitionDuration !== "0s";
      if (!slides) h.focus({ preventScroll: true });
      else {
        const done = (e) => { if (e.target !== track) return; track.removeEventListener("transitionend", done); h.focus({ preventScroll: true }); };
        track.addEventListener("transitionend", done);
      }
    }
  };
  next.addEventListener("click", () => go(i + 1, true));
  back.addEventListener("click", () => go(i - 1, true));
  for (const h of track.querySelectorAll("h2")) h.tabIndex = -1;
  // Step 2's sections open and close in one motion: the section grows while the card scrolls so its
  // heading ends at the top of the scroll area. Both run on the same frames with the same easing.
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const ease = (t) => 1 - Math.pow(1 - t, 4); // fast start, soft landing
  for (const d of track.querySelectorAll("details")) {
    const summary = d.querySelector("summary");
    const content = summary.nextElementSibling;
    const body = d.closest(".body");
    let raf = 0;
    const headingTop = () => d.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 8;
    summary.addEventListener("click", (e) => {
      e.preventDefault();
      const opening = !d.classList.contains("is-open");
      d.classList.toggle("is-open", opening); // chevron flips right away
      if (reduce.matches) {
        d.open = opening;
        if (opening) body.scrollTop = headingTop();
        return;
      }
      const from = raf ? content.getBoundingClientRect().height : opening ? 0 : content.offsetHeight;
      cancelAnimationFrame(raf);
      content.style.clipPath = "inset(0 -3rem)"; // clip top/bottom only, so the list numbers on the left stay visible
      content.style.height = `${from}px`; // set before opening so the full list never flashes
      d.open = true;
      const to = opening ? content.scrollHeight : 0;
      const scrollFrom = body.scrollTop;
      const scrollTo = opening ? headingTop() : scrollFrom;
      const t0 = performance.now(), dur = 380;
      const step = (now) => {
        const p = ease(Math.min((now - t0) / dur, 1));
        content.style.height = `${from + (to - from) * p}px`;
        content.style.opacity = String(opening ? p : 1 - p);
        body.scrollTop = scrollFrom + (scrollTo - scrollFrom) * p;
        if (p < 1) { raf = requestAnimationFrame(step); return; }
        raf = 0;
        content.style.height = content.style.opacity = content.style.clipPath = "";
        if (!opening) d.open = false;
      };
      raf = requestAnimationFrame(step);
    });
  }
  // land on the saved step without sliding there from step 1
  // Set up the first step with every transition off, so nothing (the slide, Prev, the lights) animates on load.
  const wizard = track.closest(".wizard");
  wizard.classList.add("no-anim");
  go(i, false);
  wizard.getBoundingClientRect();
  wizard.classList.remove("no-anim");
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
  L.removeItem("sss_step");
  S.setItem("sss_handed_off", "1");

  const url = buildShortcutsUrl(payload);
  for (const el of field("handoff-link")) el.href = url;
  setState("handing-off");
  location.href = url;
}

if (document.body.dataset.page === "callback") initCallback();
else initIndex();

// Show the page once the state is picked and the card is sized (one fade, no jumps), then paint the
// gradient at the final page height and fade it in. ?bg=N previews another seed.
main.classList.add("ready");
const bg = document.querySelector("canvas.bg");
if (bg && !paintGradient(bg, { seed: Number(new URLSearchParams(location.search).get("bg")) || 9 })) document.documentElement.classList.add("no-gl");
