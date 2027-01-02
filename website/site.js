// Bible Steps website: shows one language. No trackers, no cookies, no storage, nothing sent.
// Order: the address (#hy, #en, #ru), then the browser's languages, then Armenian.
(function () {
  let LANGS = ['hy', 'en', 'ru'];

  function fromBrowser() {
    let list = navigator.languages || [navigator.language || ''];
    for (let i = 0; i < list.length; i++) {
      let code = String(list[i]).slice(0, 2).toLowerCase();
      if (LANGS.indexOf(code) !== -1) return code;
    }
    return 'hy';
  }

  function choose() {
    let hash = window.location.hash.slice(1);
    return LANGS.indexOf(hash) !== -1 ? hash : fromBrowser();
  }

  function show() {
    let lang = choose();
    document.documentElement.classList.add('js');
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-lang]').forEach(function (el) {
      el.hidden = el.getAttribute('data-lang') !== lang;
    });
    document.querySelectorAll('.langs a').forEach(function (a) {
      a.setAttribute('aria-current', a.getAttribute('href') === '#' + lang ? 'true' : 'false');
    });
    let title = document.querySelector('[data-lang="' + lang + '"] h1');
    let site = document.body.getAttribute('data-site') || 'Bible Steps';
    if (title) document.title = title.textContent + ' · ' + site;
    // Keep the language when moving between pages of the site.
    document.querySelectorAll('a[data-page]').forEach(function (a) {
      a.href = a.getAttribute('data-page') + '#' + lang;
    });
  }

  window.addEventListener('hashchange', show);
  show();
})();
