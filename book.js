// ---- Floating atmosphere (hearts & petals) ----
const atmosphere = document.getElementById("atmosphere");
const symbols = ["💖", "🌸", "✨", "🎈"];
for (let i = 0; i < 16; i++) {
  const el = document.createElement("span");
  el.textContent = symbols[Math.floor(Math.random() * symbols.length)];
  el.style.left = Math.random() * 100 + "%";
  el.style.fontSize = (14 + Math.random() * 16) + "px";
  el.style.animationDuration = (12 + Math.random() * 14) + "s";
  el.style.animationDelay = (Math.random() * 14) + "s";
  atmosphere.appendChild(el);
}

// ---- Flipbook init + responsive layout ----
// Desktop/tablet: two-page spread (1000x550). Phones: one page at a time (500x550),
// scaled down with CSS so the text on every page still fits.
// number the inner pages (read by the CSS page counter)
document.querySelectorAll(".flipbook .page").forEach((el, i) => { el.dataset.n = i + 1; });

const $book = $(".flipbook");
const scaler = document.getElementById("bookScaler");
const PAGE_W = 500, PAGE_H = 550;
const startNarrow = window.innerWidth < 760;

$book.turn({
  width: startNarrow ? PAGE_W : PAGE_W * 2,
  height: PAGE_H,
  display: startNarrow ? "single" : "double",
  autoCenter: true
});

function layout() {
  const narrow = window.innerWidth < 760;
  const mode = narrow ? "single" : "double";
  const w = narrow ? PAGE_W : PAGE_W * 2;
  if ($book.turn("display") !== mode) {
    $book.turn("display", mode);
    $book.turn("size", w, PAGE_H);
  }
  scaler.style.width = w + "px";
  const s = Math.min(1, (window.innerWidth - 24) / w, (window.innerHeight - 110) / PAGE_H);
  scaler.style.transform = "translate(-50%, -50%) scale(" + s + ")";
}
layout();
scaler.classList.add("is-ready");
let resizeTimer;
window.addEventListener("resize", function () {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(layout, 120);
});

const totalPages = $book.turn("pages");

$book.bind("turning", function (event, page) {
  // page-flip sound
  const flipSound = document.getElementById("flipSound");
  try { flipSound.currentTime = 0; flipSound.play().catch(() => {}); } catch (e) {}

  // confetti when the book is closed on the back cover
  if (page >= totalPages - 1) {
    fireConfetti();
  }
});

// ---- Arrow-key navigation ----
document.addEventListener("keydown", function (e) {
  if (e.key === "ArrowRight") $book.turn("next");
  else if (e.key === "ArrowLeft") $book.turn("previous");
});

// ---- Music player ----
const music = document.getElementById("bgMusic");
const pill = document.getElementById("musicPill");
const label = document.getElementById("musicLabel");

function setPlayingUI(playing) {
  label.textContent = playing ? "Now playing..." : "Play our song";
  pill.classList.toggle("playing", playing);
  pill.setAttribute("aria-pressed", playing ? "true" : "false");
}

function toggleMusic() {
  if (!music.paused) {
    music.pause();
    setPlayingUI(false);
  } else {
    music.play().then(() => setPlayingUI(true)).catch(() => {
      console.log("Couldn't play audio — check that audio/song.mp3 exists.");
      setPlayingUI(false);
    });
  }
}
pill.addEventListener("click", toggleMusic);
pill.addEventListener("keydown", function (e) {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleMusic(); }
});

// ---- Confetti (lightweight, no external library) ----
function fireConfetti() {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = document.getElementById("confettiCanvas");
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ["#ff6f91", "#ffd6e8", "#e8defd", "#d4a373", "#fff3a3"];
  const pieces = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.3,
    size: 4 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
    speedY: 2 + Math.random() * 3,
    speedX: -1.5 + Math.random() * 3,
    rotation: Math.random() * 360,
    spin: -6 + Math.random() * 12
  }));

  let frame = 0;
  const maxFrames = 220;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach(p => {
      p.x += p.speedX;
      p.y += p.speedY;
      p.rotation += p.spin;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    });
    frame++;
    if (frame < maxFrames) {
      requestAnimationFrame(draw);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  draw();
}
