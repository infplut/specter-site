(() => {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function enableWheelSmoothing() {
    const root = document.scrollingElement;
    if (!root) return;

    let frame = null;
    let target, position, lastY, direction;
    let lastTime = 0;

    function stop() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      lastTime = 0;
    }

    function step(now) {
      // Yield immediately if native scrolling or an anchor moved the page.
      if (reducedMotion.matches || Math.abs(window.scrollY - lastY) > 1) {
        stop();
        return;
      }
      const elapsed = lastTime ? now - lastTime : 1000 / 60;
      lastTime = now;
      position += (target - position) * (1 - Math.exp(-elapsed / 65));
      const settled = Math.abs(target - position) < 1;
      window.scrollTo({ top: settled ? target : position, behavior: 'instant' });
      lastY = window.scrollY;
      if (settled) stop();
      else frame = requestAnimationFrame(step);
    }

    function onWheel(event) {
      const mode = event.deltaMode;
      const delta = event.deltaY;
      const magnitude = Math.abs(delta);
      // Only smooth line-mode and common discrete mouse steps. Keep fine pixel gestures native.
      const coarse = mode === WheelEvent.DOM_DELTA_LINE || (mode === WheelEvent.DOM_DELTA_PIXEL &&
        (magnitude % 100 === 0 || magnitude % 120 === 0));
      const control = event.target instanceof Element &&
        event.target.closest('.mobile-drawer, input, select, textarea, [contenteditable]');
      if (!delta || !coarse || !event.cancelable || event.defaultPrevented || control ||
          event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.deltaX) {
        stop();
        return;
      }

      const y = window.scrollY;
      const sign = Math.sign(delta);
      const continuing = frame !== null && Math.abs(y - lastY) <= 1 && sign === direction;
      const distance = mode === WheelEvent.DOM_DELTA_LINE ? delta * 32 : delta;
      const next = Math.max(0, Math.min(root.scrollHeight - root.clientHeight, (continuing ? target : y) + distance));
      if (!continuing) stop();
      if (next === y && !continuing) return;

      event.preventDefault();
      target = next;
      if (!continuing) {
        direction = sign;
        position = lastY = y;
        frame = requestAnimationFrame(step);
      }
    }

    function syncPreference() {
      window.removeEventListener('wheel', onWheel);
      stop();
      if (!reducedMotion.matches) window.addEventListener('wheel', onWheel, { passive: false });
    }

    window.addEventListener('pointerdown', stop, { capture: true, passive: true });
    window.addEventListener('keydown', stop, true);
    window.addEventListener('blur', stop);
    window.addEventListener('resize', stop);
    reducedMotion.addEventListener('change', syncPreference);
    syncPreference();
  }

  enableWheelSmoothing();

  function enableScrollReveals() {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (!target.matches(':focus-within')) target.classList.add('is-entering');
      }
    }, { rootMargin: '0px 0px -4px 0px' });
    document.querySelectorAll('[data-reveal]').forEach(item => observer.observe(item));
  }

  function enableScrollProgress() {
    const bar = document.querySelector('.scroll-progress');
    const root = document.scrollingElement;
    if (!bar || !root) return;
    let frame = null;

    function schedule() {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        const distance = root.scrollHeight - root.clientHeight;
        const amount = distance > 0 ? Math.min(1, Math.max(0, window.scrollY / distance)) : 0;
        bar.style.setProperty('--progress', amount);
      });
    }

    const layout = document.querySelector('main');
    if (layout && 'ResizeObserver' in window) new ResizeObserver(schedule).observe(layout);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
  }

  function enhanceTabs(list) {
    const tabs = Array.from(list.querySelectorAll('button[aria-controls]'));
    const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
    if (!tabs.length || panels.some(panel => !panel)) return;
    let activeIndex = -1;

    function select(index, moveFocus = false) {
      const changed = activeIndex !== -1 && activeIndex !== index;
      tabs.forEach((tab, i) => {
        const selected = i === index;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[i].hidden = !selected;
        if (!selected) panels[i].classList.remove('is-panel-entering');
        else if (changed) panels[i].classList.add('is-panel-entering');
      });
      activeIndex = index;
      if (moveFocus) tabs[index].focus();
    }

    list.setAttribute('role', 'tablist');
    tabs.forEach((tab, i) => {
      tab.setAttribute('role', 'tab');
      tab.id = `control-${panels[i].id}`;
      tab.style.setProperty('--tab-order', i);
      panels[i].setAttribute('role', 'tabpanel');
      panels[i].setAttribute('aria-labelledby', tab.id);
      panels[i].tabIndex = 0;

      tab.addEventListener('click', () => select(i));
      tab.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        let next;
        switch (event.key) {
          case 'ArrowRight': next = (i + 1) % tabs.length; break;
          case 'ArrowLeft': next = (i + tabs.length - 1) % tabs.length; break;
          case 'Home': next = 0; break;
          case 'End': next = tabs.length - 1; break;
          default: return;
        }
        event.preventDefault();
        select(next, true);
      });
    });
    select(0);
    list.hidden = false;
  }

  document.querySelectorAll('[data-tabs]').forEach(enhanceTabs);
  enableScrollReveals();
  enableScrollProgress();

  const logo = document.querySelector('[data-tilt-logo]');
  if (logo) {
    const properties = ['--logo-pitch', '--logo-yaw', '--logo-roll'];
    let pending = null;
    let pointerX, pointerY;

    function updateTilt() {
      pending = null;
      const { top, left, width, height } = logo.getBoundingClientRect();
      if (!width || !height || reducedMotion.matches) return;
      const clamp = value => Math.max(-1, Math.min(1, value));
      const x = clamp((pointerX - left) / width * 2 - 1);
      const y = clamp((pointerY - top) / height * 2 - 1);

      logo.setAttribute('data-tilting', '');
      logo.style.setProperty('--logo-pitch', `${(-y * 21).toFixed(2)}deg`);
      logo.style.setProperty('--logo-yaw', `${(x * 23).toFixed(2)}deg`);
      logo.style.setProperty('--logo-roll', `${(x * 4).toFixed(2)}deg`);
    }

    function track(event) {
      if (reducedMotion.matches || event.pointerType === 'touch') return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (pending === null) pending = requestAnimationFrame(updateTilt);
    }

    function resetTilt() {
      if (pending !== null) cancelAnimationFrame(pending);
      pending = null;
      logo.removeAttribute('data-tilting');
      properties.forEach(property => logo.style.removeProperty(property));
    }

    logo.addEventListener('pointerenter', track);
    logo.addEventListener('pointermove', track);
    logo.addEventListener('pointerleave', resetTilt);
    logo.addEventListener('pointercancel', resetTilt);
    window.addEventListener('blur', resetTilt);
    reducedMotion.addEventListener('change', resetTilt);
  }

  const menu = document.getElementById('mobileMenu');
  if (menu) {
    const summary = menu.querySelector('summary');
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !menu.open) return;
      event.preventDefault();
      menu.open = false;
      summary.focus();
    });
    document.addEventListener('pointerdown', event => {
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    menu.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      menu.open = false;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    });
    const narrow = window.matchMedia('(max-width: 920px)');
    narrow.addEventListener('change', event => {
      if (!event.matches) menu.open = false;
    });
  }

  // These switches only change the look of the static mockups on this page.
  document.querySelectorAll('.ui-mock .toggle').forEach(decoration => {
    const label = decoration.previousElementSibling;
    if (!label) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = decoration.className;
    button.setAttribute('role', 'switch');
    button.setAttribute('aria-label', label.textContent.trim());
    button.setAttribute('aria-checked', String(button.classList.contains('on')));
    button.addEventListener('click', () => {
      button.setAttribute('aria-checked', String(button.classList.toggle('on')));
    });
    decoration.replaceWith(button);
  });
})();
