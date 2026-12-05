#!/usr/bin/env node
// Usage: node tools/make-pin-hash.js 1710
// Prints the SALT and HASH lines to paste at the top of pin.js.
// The PIN itself is never stored in the project - only a salted PBKDF2 hash.
const crypto = require('crypto');
const pin = process.argv[2];
if (!/^\d{4}$/.test(pin || '')) { console.error('Give a 4-digit PIN, e.g. node tools/make-pin-hash.js 1710'); process.exit(1); }
const ITER = 200000;
const salt = crypto.randomBytes(16);
const hash = crypto.pbkdf2Sync(pin, salt, ITER, 32, 'sha256');
console.log(`const PIN_SALT = "${salt.toString('hex')}";`);
console.log(`const PIN_HASH = "${hash.toString('hex')}";`);
console.log(`const PIN_ITER = ${ITER};`);
