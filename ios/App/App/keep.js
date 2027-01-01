// runs in the iPhone app only, before the page's own scripts: see SohbaViewController.
// keeps a copy of everything the app saved, and puts it back if iOS emptied the storage
(function (saved) {
  if (location.protocol !== 'capacitor:') return;
  var MARK = 'sohba.kept';
  var post = function (data) { window.webkit.messageHandlers.sohbaKeep.postMessage(data); };
  var mine = function (k) { return k.indexOf('sohba.') === 0 && k !== MARK; };

  try {
    // the mark goes with the rest when iOS clears it. while it is there, what is
    // missing was removed by the person, and stays removed
    if (!localStorage.getItem(MARK)) {
      for (var k in saved || {}) if (mine(k) && localStorage.getItem(k) === null) localStorage.setItem(k, saved[k]);
      localStorage.setItem(MARK, '1');
    }
  } catch (e) { /* full or blocked: the copy outside is still whole, and is not touched */ return; }

  var last = '';
  function send() {
    try {
      // emptied while the app is open: that is not a change of his
      if (!localStorage.getItem(MARK)) return;
      var all = {};
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (mine(key)) all[key] = localStorage.getItem(key);
      }
      var text = JSON.stringify(all);
      if (text === last) return;
      post(all);
      last = text;
    } catch (e) { /* the next change tries again */ }
  }

  var timer;
  var soon = function () { clearTimeout(timer); timer = setTimeout(send, 800); };
  ['setItem', 'removeItem', 'clear'].forEach(function (name) {
    var real = Storage.prototype[name];
    Storage.prototype[name] = function () {
      var out = real.apply(this, arguments);
      if (this === localStorage) {
        // «clear» by the page takes the mark too: put it back, or it would all return
        if (name === 'clear') localStorage.setItem(MARK, '1');
        soon();
      }
      return out;
    };
  });
  // leaving the app: what was just changed must not wait for the timer
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') send(); });
  window.addEventListener('pagehide', send);
  soon();
})(__SAVED__);
