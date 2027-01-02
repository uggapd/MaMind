/* MaMind Auto-Login Redirect (CSP-safe: script-src 'self') */
(function () {
  try {
    if (location.search.indexOf('landing=1') !== -1) return;
    if (localStorage.getItem('mm_auto_google') === '1') {
      location.replace('/app.html?mode=google' + (location.hash || ''));
    }
  } catch (e) {}
})();
