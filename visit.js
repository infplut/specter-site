(function () {
  'use strict';

  var API = 'https://license.specter111.site';
  var VISITOR_KEY = 'specter_visitor_id';

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    var bytes = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = [];
    for (var j = 0; j < bytes.length; j += 1) hex.push((bytes[j] + 0x100).toString(16).slice(1));
    return hex.slice(0, 4).join('') + '-' + hex.slice(4, 6).join('') + '-' + hex.slice(6, 8).join('') +
      '-' + hex.slice(8, 10).join('') + '-' + hex.slice(10).join('');
  }

  function visitorId() {
    try {
      var existing = window.localStorage.getItem(VISITOR_KEY);
      if (existing && /^[0-9a-f-]{16,64}$/i.test(existing)) return existing;
      var created = uuid();
      window.localStorage.setItem(VISITOR_KEY, created);
      return created;
    } catch (error) {
      return uuid();
    }
  }

  function pagePath() {
    var path = window.location.pathname || '/';
    if (path === '/index.html' || path === '/index.htm') path = '/';
    return path;
  }

  function referrerHost() {
    if (!document.referrer) return '';
    try { return new URL(document.referrer).hostname; } catch (error) { return ''; }
  }

  function send() {
    var payload = JSON.stringify({
      visitorId: visitorId(),
      path: pagePath(),
      referrer: referrerHost()
    });
    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
        if (navigator.sendBeacon(API + '/v1/visit', blob)) return;
      }
    } catch (error) { /* fall back to fetch */ }
    try {
      fetch(API + '/v1/visit', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: payload,
        keepalive: true,
        credentials: 'omit'
      }).catch(function () {});
    } catch (error) { /* analytics must never break the page */ }
  }

  if (document.readyState === 'complete') send();
  else window.addEventListener('load', send, { once: true });
})();
