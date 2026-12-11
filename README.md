# Birthday_book

A passcode-protected flip-book birthday gift: `index.html` (passcode) → `HBD.html` (greeting) → `Book.html` (the flip-book).

## Changing the passcode
The PIN is not stored in the code, only a salted PBKDF2 hash.

    node tools/make-pin-hash.js 1234

Paste the three lines it prints over the matching constants at the top of `pin.js`.

## Login with OTP (phone number)
On `index.html` there is a **📱 Login with OTP** link under the keypad. It switches the same lock screen to: phone number -> 6-digit OTP (typed on the same keypad) -> unlock.
The SMS is sent by Firebase Phone Authentication (a static site cannot send SMS or generate a trustworthy code by itself).

One-time setup:
1. Create a Firebase project, enable **Authentication -> Sign-in method -> Phone**, and add your site's domain under **Authentication -> Settings -> Authorized domains** (add `localhost` for testing).
2. Paste the web app's `firebaseConfig` values into `firebase-config.js` (these are public identifiers, not secrets).
3. Register the allowed phone number (stored only as a salted hash, so only this number can log in):

       node tools/make-phone-hash.js 9876543210

   Paste the two lines it prints over `PHONE_SALT` / `PHONE_HASH` at the top of `pin.js`. Change `COUNTRY_CODE` there if it is not +91.
4. Until steps 2-3 are done, the OTP link just says "not set up yet" and the PIN keeps working.

Tip: in Firebase, **Phone -> Phone numbers for testing** lets you use a fixed number + code with no real SMS while developing. Also set an SMS region policy / usage quota in the Firebase console so nobody can run up SMS costs.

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
