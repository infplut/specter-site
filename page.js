const $ = selector => document.querySelector(selector);
if ($('#links')) initNavigation();
function initNavigation() {
const nav = $('#links');
const burger = $('.burger');
function toggleNav(open) {
  nav.classList.toggle('open', open);
  burger.setAttribute('aria-expanded', String(open));
}
burger.onclick = () => toggleNav(!nav.classList.contains('open'));
document.addEventListener('click', event => {
  if (!burger.contains(event.target)) toggleNav(false);
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('header')) toggleNav(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleNav(false);
    burger.focus();
  }
});
const links = [...nav.querySelectorAll('a')];
const header = $('header');
function activeSection() {
  header.classList.toggle('solid', scrollY > 36);
  const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const active = bottom ? links.at(-1) : links.filter(a => $(a.hash).getBoundingClientRect().top <= innerHeight * .42).pop();
  links.forEach(a => a.classList.toggle('active', a === active));
}
window.addEventListener('scroll', activeSection, {passive:true});
activeSection();
}

const photos = [...document.querySelectorAll('[data-photo]')];
const scenes = new Map([['summit', $('.scenery')]]);
function landscapeImage(name, className) {
  const picture = document.createElement('picture');
  picture.className = className;
  const source = document.createElement('source');
  source.media = '(max-aspect-ratio: 3/4)';
  source.srcset = `assets/${name}-m.webp`;
  const image = new Image();
  image.alt = '';
  picture.append(source, image);
  image.src = `assets/${name}.webp`;
  return picture;
}

// Keep the full photograph visible until every transparent layer is ready.
async function prepareSummit() {
  const summit = scenes.get('summit');
  if (summit.querySelector('.planes')) return;
  const planes = document.createElement('div');
  planes.className = 'planes';
  for (const layer of ['valley','ridge','peak']) {
    planes.append(landscapeImage(`summit-${layer}`, layer));
  }
  summit.append(planes);
  try {
    await Promise.all([...planes.querySelectorAll('img')].map(img => img.decode()));
    planes.classList.add('ready');
  } catch {
    planes.remove();
  }
}

let requested = 'summit';
async function changePhoto(name) {
  requested = name;
  if (!scenes.has(name)) {
    const scene = document.createElement('div');
    scene.className = `scenery ${name}`;
    scene.setAttribute('aria-hidden','true');
    scene.append(landscapeImage(name, 'panorama'));
    $('.hero').prepend(scene);
    scenes.set(name, scene);
  }
  const scene = scenes.get(name);
  try { await scene.querySelector('img').decode(); }
  catch { return; }
  if (requested !== name) return;
  scenes.forEach(node => node.classList.toggle('visible', node === scene));
  if (name === 'summit' && document.body.classList.contains('animated')) prepareSummit();
  $('.hero').dataset.landscape = name;
  photos.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.photo === name)));
  try { localStorage.setItem('specter-landscape',name); } catch {}
}
photos.forEach(button => button.onclick = () => changePhoto(button.dataset.photo));
try {
  const saved = localStorage.getItem('specter-landscape');
  if (saved && photos.some(button=>button.dataset.photo===saved)) changePhoto(saved);
} catch {}

if ($('.showcase')) initGallery();
function initGallery() {
const views = [
  ['esp', 'ESP и предпросмотр модели'],
  ['aim', 'Aim — настройки прицела'],
  ['movement', 'Movement — настройки движения'],
  ['executor', 'Executor — редактор скриптов']
];
const buttons = [...document.querySelectorAll('.tabs button')];
const shot = $('.main-shot img');
const extra = $('.extra');
let current = 0;
function show(index) {
  current = (index + views.length) % views.length;
  const [name, title] = views[current];
  shot.src = `assets/ui-${name}.png`;
  shot.alt = title;
  extra.hidden = current !== 0;
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(current === i)));
  $('#caption').textContent = title;
  $('.counter b').textContent = String(current + 1).padStart(2, '0');
}
buttons.forEach((b, i) => b.onclick = () => show(i));
$('.prev').onclick = () => show(current - 1);
$('.next').onclick = () => show(current + 1);
$('.showcase').addEventListener('keydown', e => {
  if (!['ArrowRight','ArrowLeft'].includes(e.key)) return;
  e.preventDefault();
  show(current + (e.key === 'ArrowRight' ? 1 : -1));
  buttons[current].focus({preventScroll:true});
});
let start;
$('.stage').addEventListener('touchstart', e => {
  start = e.touches.length === 1 ? e.touches[0] : null;
}, {passive:true});
$('.stage').addEventListener('touchend', e => {
  if (!start) return;
  const end = e.changedTouches[0], dx = end.clientX-start.clientX;
  if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY-start.clientY)*1.5)) show(current + (dx<0 ? 1 : -1));
  start = null;
}, {passive:true});
const dialog = $('dialog');
function enlarge(image) {
  const preview = $('dialog img');
  preview.src = image.src;
  preview.alt = image.alt;
  preview.classList.toggle('portrait', image.parentElement === extra);
  dialog.showModal();
}
$('.main-shot').onclick = $('.enlarge').onclick = () => enlarge(shot);
extra.onclick = () => enlarge($('.extra img'));
dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
}

// The same control pauses the camera, mist, sunlight and particles.
const motion = $('.motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function setMotion(on) {
  document.body.classList.toggle('animated', on);
  if (on && requested === 'summit') prepareSummit();
  motion.title = on ? 'Приостановить анимацию фона и частиц' : 'Запустить анимацию фона и частиц';
  motion.setAttribute('aria-label', motion.title);
}
let motionEnabled = !reduced.matches;
try {
  const choice = sessionStorage.getItem('specter-motion');
  if (choice !== null) motionEnabled = choice === 'on';
} catch {}
setMotion(motionEnabled);
reduced.addEventListener('change', () => {
  setMotion(!reduced.matches);
  try { sessionStorage.removeItem('specter-motion'); } catch {}
});
motion.onclick = () => {
  const on = !document.body.classList.contains('animated');
  setMotion(on);
  try { sessionStorage.setItem('specter-motion', on ? 'on' : 'off'); } catch {}
};
motion.hidden = false;
const visibleLayers = new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.classList.toggle('playing', entry.isIntersecting);
});
const density = new ResizeObserver(entries => {
  for (const {target, contentRect: {width, height}} of entries) {
    const count = Math.min(115, Math.ceil(width * height / 11200));
    while (target.childElementCount > count) target.lastElementChild.remove();
    while (target.childElementCount < count) {
      const mote = document.createElement('i');
      const depth = Math.random();
      mote.style.left = `${Math.random() * 100}%`;
      mote.style.top = `${Math.random() * 100}%`;
      mote.style.setProperty('--size', `${1.2 + depth ** 2 * 2.7}px`);
      mote.style.setProperty('--drift', `${Math.random() * 90 - 35}px`);
      mote.style.setProperty('--light', 0.35 + Math.random() * 0.55);
      mote.style.animationDuration = `${19 - depth * 10}s`;
      mote.style.animationDelay = `${-Math.random() * 20}s`;
      target.append(mote);
    }
  }
});
for (const layer of document.querySelectorAll('.particles')) {
  visibleLayers.observe(layer.parentElement);
  density.observe(layer);
}
