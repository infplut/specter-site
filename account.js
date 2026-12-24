(function () {
  'use strict';

  function resolveApiBases(hostname) {
    return (hostname === 'localhost' || hostname === '127.0.0.1')
      ? ['http://127.0.0.1:8787']
      : ['https://api.specter111.site', 'https://license.specter111.site'];
  }
  const API_BASES = resolveApiBases(window.location.hostname);
  let activeApi = API_BASES[0];
  const SESSION_STORAGE_KEY = 'specter_portal_session';
  const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
  const body = document.body;
  const loginCard = document.getElementById('loginCard');
  const dashboard = document.querySelector('.dashboard');
  const menuView = document.querySelector('.menu-view');
  const loginForm = document.getElementById('loginForm');
  const keyInput = document.getElementById('keyInput');
  const keyField = document.getElementById('keyField');
  const keyPaste = document.getElementById('keyPaste');
  const keyClear = document.getElementById('keyClear');
  const loginButton = document.getElementById('loginButton');
  const loginLabel = loginButton.querySelector('.label');
  const loginError = document.getElementById('loginError');
  const copyButton = document.getElementById('copyKey');
  const downloadButton = document.getElementById('downloadButton');
  const updateNote = document.getElementById('updateNote');
  let portalToken = '';
  let lastUpdateMeta = null;

  function token() {
    if (portalToken) return portalToken;
    try {
      const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return '';
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.token === 'string' && parsed.token &&
          Number.isFinite(parsed.expiresAt) && Date.now() < parsed.expiresAt) {
        portalToken = parsed.token;
        return portalToken;
      }
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch (error) { /* sessionStorage unavailable */ }
    return '';
  }
  function setToken(value) {
    portalToken = String(value || '');
    try {
      if (portalToken) {
        window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
          token: portalToken,
          expiresAt: Date.now() + SESSION_TTL_MS
        }));
      } else {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch (error) { /* keep in memory fallback */ }
  }
  function clearToken() {
    portalToken = '';
    lastUpdateMeta = null;
    try { window.sessionStorage.removeItem(SESSION_STORAGE_KEY); } catch (error) {}
  }
  function setError(message) {
    loginError.textContent = message || '';
    loginError.hidden = !message;
    if (message) {
      keyField.classList.remove('invalid');
      void keyField.offsetWidth;
      keyField.classList.add('invalid');
    } else {
      keyField.classList.remove('invalid');
    }
  }
  function syncKeyUi() {
    keyClear.hidden = keyInput.value.length === 0;
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, timeoutMs);
    try {
      return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
    } finally {
      clearTimeout(timer);
    }
  }

  async function requestAt(base, path, options) {
    const headers = Object.assign({ Accept: 'application/json' }, options.headers || {});
    if (options.body) headers['Content-Type'] = 'application/json';
    const current = token();
    if (current) headers.Authorization = 'Bearer ' + current;
    const response = await fetchWithTimeout(base + path, Object.assign({}, options, { headers }), 7000);
    let data = {};
    try { data = await response.json(); } catch (error) { data = {}; }
    if (!response.ok) {
      const message = data.detail || data.error || 'Ошибка запроса';
      const failure = new Error(message);
      failure.status = response.status;
      throw failure;
    }
    return data;
  }

  async function request(path, options = {}) {
    let networkError = null;
    for (const base of API_BASES) {
      try {
        const data = await requestAt(base, path, options);
        activeApi = base;
        return data;
      } catch (error) {
        if (!error || (error.name !== 'TypeError' && error.name !== 'AbortError')) throw error;
        networkError = error;
      }
    }
    const failure = new Error('Не удалось связаться с сервером. Отключи VPN/блокировщик, попробуй другой браузер или сеть.');
    failure.cause = networkError;
    throw failure;
  }

  function formatDate(value) {
    if (!value) return 'Бессрочно';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('ru-RU');
  }

  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  const productSpecterState = document.getElementById('productSpecterState');
  function renderProductStatus(element, enabled) {
    if (!element) return;
    element.textContent = enabled ? 'Включён' : 'Недоступен';
    element.className = 'status' + (enabled ? '' : ' off');
  }
  function renderProducts(products) {
    renderProductStatus(productSpecterState, !products || products.specter !== false);
  }

  function showDashboard() {
    loginCard.hidden = true;
    if (menuView) menuView.hidden = true;
    dashboard.hidden = false;
    body.classList.add('dashboard-open');
    document.title = 'Личный кабинет — Specter';
    setError('');
  }

  function showLogin() {
    dashboard.hidden = true;
    loginCard.hidden = false;
    if (menuView) menuView.hidden = false;
    body.classList.remove('dashboard-open');
    document.title = 'Вход — Specter';
  }

  function render(license) {
    showDashboard();
    const fullKey = license.key || license.keyHint || '—';
    const blocks = String(fullKey).split('-').filter(Boolean);
    const shortId = (blocks.length ? blocks[blocks.length - 1] : String(fullKey)).replace(/[^A-Za-z0-9]/g, '').slice(-6) || 'SPECTER';
    const days = license.daysLeft;
    const daysText = days === null || days === undefined ? 'Бессрочно' : (days <= 0 ? '0 дней' : days + ' ' + plural(days, 'день', 'дня', 'дней'));
    const statusText = license.status === 'active' ? 'Активен' : license.status === 'suspended' ? 'Приостановлен' : license.status === 'banned' ? 'Забанен' : license.status;
    const expiresText = formatDate(license.expiresAt);
    document.getElementById('greetName').textContent = shortId;
    document.getElementById('sideId').textContent = shortId;
    document.getElementById('rowKey').textContent = fullKey;
    document.getElementById('daysLeft').textContent = daysText;
    document.getElementById('expiresAt').textContent = expiresText;
    document.getElementById('rowExpires').textContent = expiresText;
    document.getElementById('machines').textContent = license.machines ?? 0;
    document.getElementById('maxMachines').textContent = license.maxMachines ?? 1;
    ['statusBadge', 'subBadge'].forEach(function (id) {
      const badge = document.getElementById(id);
      badge.textContent = statusText;
      badge.className = 'status ' + (license.status || '');
    });
    const rowStatus = document.getElementById('rowStatus');
    rowStatus.textContent = statusText;
    rowStatus.className = license.status === 'active' ? 'positive' : (license.status === 'suspended' ? 'suspended' : 'negative');
    renderProducts(license.products);
  }

  async function sha256Hex(buffer) {
    if (!window.crypto || !window.crypto.subtle) return '';
    const digest = await window.crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function setDownloadEnabled(enabled) {
    downloadButton.disabled = !enabled;
  }

  async function downloadUpdate(button) {
    const labelEl = button.querySelector('.label');
    const label = labelEl ? labelEl.textContent : button.textContent;
    button.disabled = true;
    if (labelEl) labelEl.textContent = 'Скачивание...'; else button.textContent = 'Скачивание...';
    updateNote.textContent = '';
    try {
      const response = await fetchWithTimeout(activeApi + '/v1/portal/download', {
        headers: { Authorization: 'Bearer ' + token(), Accept: 'application/zip' },
      }, 60000);
      if (!response.ok) {
        let data = {};
        try { data = await response.json(); } catch (error) { data = {}; }
        throw new Error(data.detail || data.error || 'Не удалось скачать файл');
      }
      const buffer = await response.arrayBuffer();
      const expectedSha = (response.headers.get('x-specter-sha256') || (lastUpdateMeta && lastUpdateMeta.sha256) || '').toLowerCase();
      if (expectedSha && /^[0-9a-f]{64}$/.test(expectedSha)) {
        const actualSha = await sha256Hex(buffer);
        if (actualSha && actualSha !== expectedSha) {
          throw new Error('Контрольная сумма SHA-256 файла не совпала.');
        }
      }
      const blob = new Blob([buffer], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = (lastUpdateMeta && lastUpdateMeta.file) ? lastUpdateMeta.file : 'Specter-1.7.5.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      updateNote.textContent = expectedSha
        ? 'Скачивание началось (SHA-256 проверен).'
        : 'Скачивание началось.';
    } catch (error) {
      updateNote.textContent = error.message;
    } finally {
      button.disabled = false;
      if (labelEl) labelEl.textContent = label; else button.textContent = label;
    }
  }

  function formatSize(bytes) {
    return bytes ? (bytes / 1048576).toFixed(1).replace('.', ',') + ' МБ' : '—';
  }

  function fillUpdateFields(data) {
    document.getElementById('upVersion').textContent = data.version || '1.7.5';
    document.getElementById('upSize').textContent = formatSize(data.size);
    const sha = document.getElementById('upSha');
    sha.textContent = data.sha256 ? data.sha256.slice(0, 12) + '…' : '—';
    sha.title = data.sha256 || '';
  }

  async function loadUpdateInfo() {
    try {
      const data = await request('/v1/portal/update-info');
      if (token()) return;
      lastUpdateMeta = data;
      fillUpdateFields(data);
      setDownloadEnabled(false);
      downloadButton.onclick = null;
      updateNote.textContent = data.available
        ? 'Войди по ключу, чтобы скачать обновление.'
        : 'Обновлений пока нет.';
    } catch (error) {
      updateNote.textContent = 'Не удалось проверить обновления.';
    }
  }

  async function loadUpdate() {
    try {
      const data = await request('/v1/portal/update');
      lastUpdateMeta = data;
      fillUpdateFields(data);
      setDownloadEnabled(!!data.available);
      downloadButton.onclick = data.available ? function () { downloadUpdate(downloadButton); } : null;
      updateNote.textContent = data.available ? '' : 'Обновлений пока нет.';
    } catch (error) {
      updateNote.textContent = error.message;
    }
  }

  async function refresh() {
    try {
      const data = await request('/v1/portal/me');
      render(data.license);
      await loadUpdate();
    } catch (error) {
      clearToken();
      showLogin();
      if (error.status === 401) setError('Сессия истекла. Войди по ключу заново.');
      else setError(error.message);
    }
  }

  loginForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    const key = keyInput.value.trim();
    if (!key) { setError('Введи ключ.'); return; }
    setError('');
    loginButton.disabled = true;
    loginButton.classList.add('busy');
    loginLabel.textContent = 'Проверка...';
    try {
      const data = await request('/v1/portal/login', {
        method: 'POST',
        body: JSON.stringify({ key: key }),
      });
      setToken(data.token);
      keyInput.value = '';
      syncKeyUi();
      render(data.license);
      await loadUpdate();
    } catch (error) {
      setError(error.message);
      if (document.activeElement !== keyInput) keyInput.focus();
    } finally {
      loginButton.disabled = false;
      loginButton.classList.remove('busy');
      loginLabel.textContent = 'Войти';
    }
  });

  function cleanKey(value) {
    return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  }

  keyInput.addEventListener('input', function () {
    const clean = cleanKey(keyInput.value);
    if (clean !== keyInput.value) keyInput.value = clean;
    syncKeyUi();
    if (!loginError.hidden) setError('');
  });

  keyPaste.addEventListener('click', async function () {
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        setError('В буфере пусто — скопируй ключ ещё раз.');
        keyInput.focus();
        return;
      }
      keyInput.value = cleanKey(text);
      setError('');
      syncKeyUi();
      keyInput.focus();
    } catch (error) {
      keyInput.focus();
      setError('Браузер не дал доступ к буферу. Вставь ключ вручную (Ctrl+V).');
    }
  });

  keyClear.addEventListener('click', function () {
    keyInput.value = '';
    setError('');
    syncKeyUi();
    keyInput.focus();
  });

  document.getElementById('logout').addEventListener('click', function () {
    clearToken();
    showLogin();
    setError('');
    syncKeyUi();
    window.scrollTo({ top: 0 });
  });

  copyButton.addEventListener('click', async function () {
    const value = document.getElementById('rowKey').textContent.trim();
    if (!value || value === '—') return;
    const label = copyButton.querySelector('span');
    try {
      await navigator.clipboard.writeText(value);
      label.textContent = 'Скопировано';
      setTimeout(function () { label.textContent = 'Скопировать'; }, 1500);
    } catch (error) {
      label.textContent = 'Не удалось';
      setTimeout(function () { label.textContent = 'Скопировать'; }, 1500);
    }
  });

  document.querySelectorAll('.dash-links button').forEach(function (item) {
    item.addEventListener('click', function () {
      const pane = document.getElementById(item.getAttribute('aria-controls'));
      if (pane) {
        pane.focus({ preventScroll: true });
        pane.scrollIntoView({ block: 'nearest' });
      }
      document.querySelectorAll('.dash-links button').forEach(function (other) {
        other.toggleAttribute('aria-current', other === item);
      });
    });
  });

  if (token()) refresh();
  else loadUpdateInfo();
})();
