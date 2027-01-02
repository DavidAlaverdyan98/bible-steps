// Bible Steps: the invite page (Task 4.4, D20, D77). The host has no routing, so every unknown path
// lands on 404.html. For /i/<code> this page is what people WITHOUT the app see: with the app
// installed, the phone opens the app instead and this page never loads. The code never leaves
// this page: it only goes into the "Open in Bible Steps" link.
(function () {
  // Store pages. Replace APP_STORE_ID once the app is in the App Store (website/README.md).
  let STORES = {
    ios: 'https://apps.apple.com/app/idAPP_STORE_ID',
    android: 'https://play.google.com/store/apps/details?id=am.david.biblesteps',
  };
  // The same code pattern the app and the friends function accept (D20).
  let match = /^\/i\/([A-Za-z0-9_-]{1,64})\/?$/.exec(window.location.pathname);
  if (!match) return;
  let code = match[1];
  document.querySelectorAll('[data-missing]').forEach(function (el) {
    el.hidden = true;
  });
  document.querySelectorAll('[data-invite]').forEach(function (el) {
    el.hidden = false;
  });
  document.querySelectorAll('[data-open]').forEach(function (a) {
    a.href = 'biblesteps://invite/' + code;
  });
  document.querySelectorAll('[data-store]').forEach(function (a) {
    a.href = STORES[a.getAttribute('data-store')];
  });
})();
