// Passcode gate. The PIN is not stored here - only a salted PBKDF2 hash.
// To change the PIN:  node tools/make-pin-hash.js 1234  and paste the output below.
const PIN_SALT = "42044bd38c078070010d18eacfa46fda";
const PIN_HASH = "75e6f5d725bf43633be29381821d35cb9d53be564eabc54c2d677c237d25cbbf";
const PIN_ITER = 200000;

const UNLOCK_MINUTES = 120;      // how long the unlock lasts on this device
<<<<<<< HEAD
const FREE_TRIES = 5;            // wrong tries allowed before a lockout starts
=======
const FREE_TRIES = 3;            // wrong tries allowed before a lockout starts
>>>>>>> 15bb5960a5a65c5ceb78fa0e324f311dc6ff83c5
const BASE_LOCK_SECONDS = 30;    // lockout doubles each further round, max 15 min

const dots = [0, 1, 2, 3].map(i => document.getElementById("dot" + i));
const hint = document.getElementById("pinHint");
const lockIcon = document.getElementById("lockIcon");
const overlay = document.getElementById("pin-overlay");
const DEFAULT_HINT = "✨ Enter your 4-digit code";

let current = "";
let busy = false;        // true while checking / showing an error / locked out
let lockTimer = null;

// ---- Floating atmosphere ----
const atmosphere = document.getElementById("atmosphere");
const symbols = ["💛", "✨", "🎀", "💫"];
for (let i = 0; i < 14; i++) {
  const el = document.createElement("span");
  el.textContent = symbols[Math.floor(Math.random() * symbols.length)];
  el.style.left = Math.random() * 100 + "%";
  el.style.fontSize = (14 + Math.random() * 14) + "px";
  el.style.animationDuration = (12 + Math.random() * 14) + "s";
  el.style.animationDelay = (Math.random() * 14) + "s";
  atmosphere.appendChild(el);
}

// ---- helpers ----
const hexToBytes = h => Uint8Array.from(h.match(/.{2}/g).map(b => parseInt(b, 16)));
const bytesToHex = b => Array.from(b).map(x => x.toString(16).padStart(2, "0")).join("");

async function hashPin(pin) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: hexToBytes(PIN_SALT), iterations: PIN_ITER }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function readLock() { try { return JSON.parse(localStorage.getItem("bb_lock") || "{}"); } catch (e) { return {}; } }
function writeLock(o) { try { localStorage.setItem("bb_lock", JSON.stringify(o)); } catch (e) {} }

function updateDisplay() {
  dots.forEach((d, i) => {
    d.classList.remove("filled", "error", "success");
    if (i < current.length) { d.classList.add("filled"); d.textContent = "●"; }
    else { d.textContent = "✦"; }
  });
}
function resetHint() {
  hint.textContent = DEFAULT_HINT;
  hint.classList.remove("error-msg", "success-msg");
}

// ---- lockout ----
function startLockCountdown(until) {
  busy = true;
  clearInterval(lockTimer);
  const tick = () => {
    const left = Math.ceil((until - Date.now()) / 1000);
    if (left <= 0) {
      clearInterval(lockTimer);
      current = ""; updateDisplay(); resetHint(); busy = false;
      return;
    }
    hint.textContent = "Too many tries — wait " + left + "s 🔒";
    hint.classList.add("error-msg");
  };
  tick();
  lockTimer = setInterval(tick, 500);
}
function registerFailure() {
  const st = readLock();
  const fails = (st.fails || 0) + 1;
  let until = 0;
  if (fails >= FREE_TRIES) {
    const round = Math.floor(fails / FREE_TRIES) - 1;           // 0,1,2...
    const secs = Math.min(BASE_LOCK_SECONDS * Math.pow(2, round), 900);
    until = Date.now() + secs * 1000;
  }
  writeLock({ fails, until });
  return until;
}

// ---- result handlers ----
function triggerError() {
  dots.forEach(d => { d.classList.remove("filled"); d.classList.add("error"); d.textContent = "✕"; });
  const until = registerFailure();
  if (until) { startLockCountdown(until); return; }
  hint.textContent = "Wrong passcode — try again 💔";
  hint.classList.add("error-msg");
  setTimeout(() => { current = ""; updateDisplay(); resetHint(); busy = false; }, 1200);
}

function triggerSuccess() {
  writeLock({});
  const until = String(Date.now() + UNLOCK_MINUTES * 60 * 1000);
  try { localStorage.setItem("bb_unlock_until", until); } catch (e) {}
  try { sessionStorage.setItem("bb_unlock_until", until); } catch (e) {}
  dots.forEach(d => { d.classList.remove("filled", "error"); d.classList.add("success"); d.textContent = "★"; });
  lockIcon.textContent = "🔓";
  lockIcon.classList.add("unlocked");
  hint.textContent = "Unlocked! 💛 Opening your gift...";
  hint.classList.add("success-msg");
  setTimeout(() => overlay.classList.add("fade-out"), 650);
<<<<<<< HEAD
  setTimeout(() => window.navigateWithTransition("HBD.html"), 650);
=======
  setTimeout(() => { window.location.href = "HBD.html"; }, 1250);
>>>>>>> 15bb5960a5a65c5ceb78fa0e324f311dc6ff83c5
}

async function checkPin() {
  try {
    const h = await hashPin(current);
    if (safeEqual(h, PIN_HASH)) triggerSuccess(); else triggerError();
  } catch (e) {
    busy = true;
    hint.textContent = "Please open this page over https 🔒";
    hint.classList.add("error-msg");
  }
}

// ---- input ----
function handleInput(val) {
  if (busy || current.length >= 4) return;
  current += val;
  updateDisplay();
  if (current.length === 4) {
    busy = true;
    setTimeout(checkPin, 180);
  }
}
function handleDelete() {
  if (busy || current.length === 0) return;
  current = current.slice(0, -1);
  updateDisplay();
  resetHint();
}

document.querySelectorAll(".key[data-val]").forEach(btn => {
  btn.addEventListener("click", () => handleInput(btn.dataset.val));
});
document.getElementById("delBtn").addEventListener("click", handleDelete);
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key >= "0" && e.key <= "9" && e.key.length === 1) handleInput(e.key);
  else if (e.key === "Backspace") handleDelete();
});

// resume an active lockout after a page refresh
(function () {
  const st = readLock();
  if (st.until && st.until > Date.now()) startLockCountdown(st.until);
})();
