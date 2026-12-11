// Passcode gate. The PIN is not stored here - only a salted PBKDF2 hash.
// To change the PIN:  node tools/make-pin-hash.js 1234  and paste the output below.
const PIN_SALT = "42044bd38c078070010d18eacfa46fda";
const PIN_HASH = "75e6f5d725bf43633be29381821d35cb9d53be564eabc54c2d677c237d25cbbf";
const PIN_ITER = 200000;

// OTP login (phone number). Only the registered number is allowed - stored as a salted hash, like the PIN.
// To set it:  node tools/make-phone-hash.js 9876543210  and paste the two lines below.
const COUNTRY_CODE = "+91";
const PHONE_SALT = "";
const PHONE_HASH = "";
const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;
const FB_BASE = "https://www.gstatic.com/firebasejs/10.12.2/";

const UNLOCK_MINUTES = 120;      // how long the unlock lasts on this device
const FREE_TRIES = 5;            // wrong tries allowed before a lockout starts
const BASE_LOCK_SECONDS = 30;    // lockout doubles each further round, max 15 min

const display = document.getElementById("pinDisplay");
const hint = document.getElementById("pinHint");
const lockIcon = document.getElementById("lockIcon");
const overlay = document.getElementById("pin-overlay");
const titleMain = document.getElementById("pinTitleMain");
const titleSub = document.getElementById("pinSub");
const sendBtn = document.getElementById("sendBtn");
const linkOtp = document.getElementById("linkOtp");
const linkPin = document.getElementById("linkPin");
const linkResend = document.getElementById("linkResend");
const linkChange = document.getElementById("linkChange");

const MODES = {
  pin:   { len: 4,          title: "Enter a passcode", sub: "This book is locked with love 💛", hint: "✨ Enter your 4-digit code" },
  phone: { len: 10,         title: "Login with OTP",   sub: "Enter your registered phone number 📱", hint: "📱 Enter your 10-digit number" },
  otp:   { len: OTP_LENGTH, title: "Enter the OTP",    sub: "", hint: "✨ Enter the " + OTP_LENGTH + "-digit OTP" }
};

let mode = "pin";        // "pin" | "phone" | "otp"
let current = "";
let busy = false;        // true while checking / showing an error / locked out
let lockTimer = null;
let dots = [];
let phoneBox = null;
let phoneDigits = "";
let confirmation = null; // Firebase confirmationResult
let recaptcha = null;
let resendTimer = null;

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

async function hashWith(secret, saltHex) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: hexToBytes(saltHex), iterations: PIN_ITER }, key, 256);
  return bytesToHex(new Uint8Array(bits));
}
const hashPin = pin => hashWith(pin, PIN_SALT);
async function isRegisteredPhone(e164) {
  if (!PHONE_SALT || !PHONE_HASH) return false;
  return safeEqual(await hashWith(e164, PHONE_SALT), PHONE_HASH);
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function readLock() { try { return JSON.parse(localStorage.getItem("bb_lock") || "{}"); } catch (e) { return {}; } }
function writeLock(o) { try { localStorage.setItem("bb_lock", JSON.stringify(o)); } catch (e) {} }

function buildDisplay() {
  display.innerHTML = "";
  display.classList.toggle("six", mode === "otp");
  dots = []; phoneBox = null;
  if (mode === "phone") {
    phoneBox = document.createElement("div");
    phoneBox.className = "phone-box";
    display.appendChild(phoneBox);
  } else {
    for (let i = 0; i < MODES[mode].len; i++) {
      const d = document.createElement("div");
      d.className = "pin-dot" + (mode === "otp" ? " six" : "");
      d.id = "dot" + i;
      d.textContent = "✦";
      display.appendChild(d);
      dots.push(d);
    }
  }
  updateDisplay();
}
function updateDisplay() {
  if (phoneBox) {
    phoneBox.classList.remove("error", "success");
    const pad = (current + "––––––––––").slice(0, 10);
    phoneBox.innerHTML = '<span class="cc"></span><span class="num"></span>';
    phoneBox.firstChild.textContent = COUNTRY_CODE;
    phoneBox.lastChild.textContent = pad.slice(0, 5) + " " + pad.slice(5);
    sendBtn.disabled = current.length !== 10;
    return;
  }
  dots.forEach((d, i) => {
    d.classList.remove("filled", "error", "success");
    if (i < current.length) { d.classList.add("filled"); d.textContent = "●"; }
    else { d.textContent = "✦"; }
  });
}
function resetHint() {
  hint.textContent = MODES[mode].hint;
  hint.classList.remove("error-msg", "success-msg");
}
function showError(msg) {
  hint.textContent = msg;
  hint.classList.remove("success-msg");
  hint.classList.add("error-msg");
}
function maskedPhone() { return COUNTRY_CODE + " ••••••" + phoneDigits.slice(-4); }

function setMode(m) {
  mode = m;
  current = "";
  busy = false;
  clearInterval(resendTimer);
  titleMain.textContent = MODES[m].title;
  titleSub.textContent = m === "otp" ? "Sent to " + maskedPhone() : MODES[m].sub;
  sendBtn.hidden = m !== "phone";
  linkOtp.hidden = m !== "pin";
  linkPin.hidden = m === "pin";
  linkResend.hidden = m !== "otp";
  linkChange.hidden = m !== "otp";
  buildDisplay();
  resetHint();
  if (m === "otp") startResendCountdown();
  // keep an active lockout visible when switching modes
  const st = readLock();
  if (st.until && st.until > Date.now()) startLockCountdown(st.until);
}

function startResendCountdown() {
  let left = RESEND_SECONDS;
  linkResend.disabled = true;
  const tick = () => {
    if (left <= 0) { clearInterval(resendTimer); linkResend.disabled = false; linkResend.textContent = "Resend OTP"; return; }
    linkResend.textContent = "Resend OTP in " + left + "s";
    left--;
  };
  tick();
  resendTimer = setInterval(tick, 1000);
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
function triggerError(msg) {
  dots.forEach(d => { d.classList.remove("filled"); d.classList.add("error"); d.textContent = "✕"; });
  if (phoneBox) phoneBox.classList.add("error");
  const until = registerFailure();
  if (until) { startLockCountdown(until); return; }
  showError(msg || (mode === "otp" ? "Wrong OTP — try again 💔" : "Wrong passcode — try again 💔"));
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
  setTimeout(() => window.navigateWithTransition("HBD.html"), 650);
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

// ---- OTP (Firebase phone auth) ----
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src; el.onload = resolve;
    el.onerror = () => reject(new Error("load failed: " + src));
    document.head.appendChild(el);
  });
}
async function getFirebaseAuth() {
  if (!window.firebase) {
    await loadScript(FB_BASE + "firebase-app-compat.js");
    await loadScript(FB_BASE + "firebase-auth-compat.js");
  }
  if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
  return firebase.auth();
}
function otpConfigured() {
  const c = window.FIREBASE_CONFIG || {};
  return !!(c.apiKey && c.authDomain && c.projectId && PHONE_SALT && PHONE_HASH);
}
function otpErrorText(e) {
  switch (e && e.code) {
    case "auth/too-many-requests": return "Too many requests — try again later 🔒";
    case "auth/invalid-phone-number": return "That phone number looks invalid 💔";
    case "auth/network-request-failed": return "No connection — check your internet 📶";
    case "auth/quota-exceeded": return "SMS limit reached — use the passcode 💛";
    default: return "Couldn't send the OTP — try again 💔";
  }
}

async function sendOtp(digits) {
  const st = readLock();
  if (st.until && st.until > Date.now()) { startLockCountdown(st.until); return; }
  if (!otpConfigured()) { showError("OTP login isn't set up yet — use the passcode 💛"); return; }
  busy = true; sendBtn.disabled = true; linkResend.disabled = true;
  hint.classList.remove("error-msg");
  hint.textContent = "Sending OTP… ⏳";
  try {
    const e164 = COUNTRY_CODE + digits;
    if (!(await isRegisteredPhone(e164))) {
      const until = registerFailure();
      if (until) { startLockCountdown(until); return; }
      showError("That number isn't registered 💔");
      busy = false; sendBtn.disabled = false;
      return;
    }
    const auth = await getFirebaseAuth();
    if (!recaptcha) recaptcha = new firebase.auth.RecaptchaVerifier("recaptcha-container", { size: "invisible" });
    confirmation = await auth.signInWithPhoneNumber(e164, recaptcha);
    phoneDigits = digits;
    setMode("otp");
    hint.textContent = "OTP sent ✅ Enter it below";
  } catch (e) {
    try { if (recaptcha) recaptcha.clear(); } catch (_) {}
    recaptcha = null;
    showError(otpErrorText(e));
    busy = false; sendBtn.disabled = current.length !== 10;
    if (mode === "otp") startResendCountdown();
  }
}

async function checkOtp() {
  try {
    const result = await confirmation.confirm(current);
    const phone = result && result.user && result.user.phoneNumber;
    try { await firebase.auth().signOut(); } catch (_) {}   // we only needed the proof, not a session
    if (phone && await isRegisteredPhone(phone)) triggerSuccess(); else triggerError("This number isn't registered 💔");
  } catch (e) {
    if (e && e.code === "auth/code-expired") {
      showError("OTP expired — request a new one ⏱️");
      busy = false; current = ""; updateDisplay();
    } else if (e && e.code === "auth/too-many-requests") {
      showError("Too many tries — wait a while 🔒");
      setTimeout(() => { current = ""; updateDisplay(); busy = false; }, 1200);
    } else if (e && e.code === "auth/network-request-failed") {
      showError("No connection — check your internet 📶");
      setTimeout(() => { current = ""; updateDisplay(); busy = false; }, 1200);
    } else {
      triggerError("Wrong OTP — try again 💔");
    }
  }
}

// ---- input ----
function handleInput(val) {
  if (busy || current.length >= MODES[mode].len) return;
  current += val;
  updateDisplay();
  if (mode === "pin" && current.length === 4) { busy = true; setTimeout(checkPin, 180); }
  else if (mode === "otp" && current.length === OTP_LENGTH) { busy = true; setTimeout(checkOtp, 180); }
}
function handleDelete() {
  if (busy || current.length === 0) return;
  current = current.slice(0, -1);
  updateDisplay();
  resetHint();
}
function handleSend() {
  if (busy || mode !== "phone" || current.length !== 10) return;
  sendOtp(current);
}

document.querySelectorAll(".key[data-val]").forEach(btn => {
  btn.addEventListener("click", () => handleInput(btn.dataset.val));
});
document.getElementById("delBtn").addEventListener("click", handleDelete);
sendBtn.addEventListener("click", handleSend);
linkOtp.addEventListener("click", () => { if (!busy) setMode("phone"); });
linkPin.addEventListener("click", () => { if (!busy) { confirmation = null; setMode("pin"); } });
linkChange.addEventListener("click", () => { if (!busy) { confirmation = null; setMode("phone"); } });
linkResend.addEventListener("click", () => {
  if (busy || linkResend.disabled) return;
  const d = phoneDigits;
  setMode("phone"); current = d; updateDisplay();
  sendOtp(d);
});
document.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key >= "0" && e.key <= "9" && e.key.length === 1) handleInput(e.key);
  else if (e.key === "Backspace") handleDelete();
  else if (e.key === "Enter") handleSend();
});

buildDisplay();

// resume an active lockout after a page refresh
(function () {
  const st = readLock();
  if (st.until && st.until > Date.now()) startLockCountdown(st.until);
})();
