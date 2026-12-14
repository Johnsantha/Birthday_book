# Birthday_book

A passcode-protected flip-book birthday gift: `index.html` (passcode) → `HBD.html` (greeting) → `Book.html` (the flip-book).

## Changing the passcode
The PIN is not stored in the code, only a salted PBKDF2 hash.

    node tools/make-pin-hash.js 1234

Paste the three lines it prints over the matching constants at the top of `pin.js`.

## How the lock works (and its limits)
This is a static site, so the lock is a **client-side "gift lock"**, not real access control:
- the passcode is checked in the browser against a hash, with a growing lockout after wrong tries;
- `HBD.html` and `Book.html` send visitors back to `index.html` unless they unlocked in this browser (unlock lasts 2 hours);
- anyone who knows the direct URL of a photo (e.g. `images/Page_9.jpg`) can still open it, and a determined person can brute-force a 4-digit PIN offline.

If the photos and messages are private, host the project somewhere private (private repo + private hosting, or password protection at the host) rather than relying on this lock.

## Tests
    npm i -D playwright && npx playwright install chromium
    node tests/run_tests.js

Covers the passcode gate, lockout, direct-URL guard, missing assets, page flipping, music, confetti, and phone layout.
