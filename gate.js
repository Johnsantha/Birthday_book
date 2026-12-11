// Loaded in <head> of HBD.html and Book.html. Sends visitors who have not
// entered the passcode back to index.html. (Client-side only - see README.)
(function () {
  var root = document.documentElement;
  root.style.visibility = 'hidden';
  var ok = false;
  try {
    var until = Number(localStorage.getItem('bb_unlock_until') || sessionStorage.getItem('bb_unlock_until') || 0);
    ok = Date.now() < until;
  } catch (e) { ok = false; }
  if (ok) { root.style.visibility = ''; }
  else { location.replace('index.html'); }
})();
