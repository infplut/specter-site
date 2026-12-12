(function () {
  'use strict';

  function resolveApiBase(hostname) {
    return (hostname === 'localhost' || hostname === '127.0.0.1')
      ? 'http://127.0.0.1:8787'
      : 'https://license.specter111.site';
  }
  var API = resolveApiBase(window.location.hostname);
  var VISITOR_KEY = 'specter_visitor_id';
  var SESSION_KEY = 'specter_visit_session';
  var SESSION_TTL = 30 * 60 * 1000;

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

  function sessionId() {
    var now = Date.now();
    try {
      var raw = window.sessionStorage.getItem(SESSION_KEY);
      if (raw) {
        var current = JSON.parse(raw);
        if (current && typeof current.id === 'string' &&
            /^[0-9a-f-]{16,64}$/i.test(current.id) &&
            Number.isFinite(current.last) && now - current.last < SESSION_TTL) {
          current.last = now;
          window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(current));
          return current.id;
        }
      }
      var created = uuid();
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ id: created, last: now }));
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
      sessionId: sessionId(),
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
