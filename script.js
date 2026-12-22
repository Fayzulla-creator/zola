const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Ember Drift (see EMBERS_PHILOSOPHY.md): seeded rising sparks steered by a slow sine current.
// Sparks are cheap sprites; the loop runs only while the canvas is on screen.
function embers(canvas, { seed = 2112, count = 70, rise = 38, sway = 22 } = {}) {
  if (innerWidth < 860) count = Math.round(count / 3);
  const ctx = canvas.getContext('2d');
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sprite = rgb => { const o = document.createElement('canvas'); o.width = o.height = 32; const g = o.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, `rgba(${rgb},1)`); r.addColorStop(.3, `rgba(${rgb},.35)`); r.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return o; };
  const warm = sprite('255,138,61'), pale = sprite('232,204,150');
  let W = 0, H = 0, t = 0, on = false;
  const fit = () => { W = canvas.width = canvas.clientWidth; H = canvas.height = canvas.clientHeight; };
  const spawn = (p, anywhere) => { p.x = rnd() * W; p.y = anywhere ? rnd() * H : H + 12; p.r = 1.2 + rnd() * rnd() * 4;
    p.vy = rise * (1.5 - p.r / 5) * (0.7 + rnd() * 0.6); p.ph = rnd() * 6.28; p.life = 6 + rnd() * 9; p.age = anywhere ? rnd() * p.life : 0; p.img = rnd() < 0.72 ? warm : pale; };
  fit(); const ps = Array.from({ length: count }, () => { const p = {}; spawn(p, true); return p; });
  addEventListener('resize', fit);
  new IntersectionObserver(e => { on = e[0].isIntersecting; }).observe(canvas);
  gsap.ticker.add((_, ms) => {
    if (!on) return;
    const dt = Math.min(ms, 50) / 1000; t += dt;
    ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
    for (const p of ps) {
      p.age += dt; p.y -= p.vy * dt;
      p.x += (Math.sin(p.y * 0.004 + t * 0.35 + p.ph * 0.2) * sway + Math.sin(p.y * 0.013 - t * 0.8 + p.ph) * sway * 0.4) * dt;
      if (p.age > p.life || p.y < -20) spawn(p, false);
      const k = Math.min(p.age / 1.2, 1) * Math.pow(1 - p.age / p.life, 0.8) * (0.55 + 0.45 * Math.sin(t * 3 + p.ph));
      ctx.globalAlpha = Math.max(0, k) * 0.9; const d = p.r * 8; ctx.drawImage(p.img, p.x - d / 2, p.y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;
  });
}

// reduced motion: no scrubbing, so show a mid-orbit frame instead of the first one
if (reduce) document.querySelectorAll('[data-still]').forEach(im => { im.src = im.dataset.still; });

// smooth wheel scroll on one loop with GSAP; touch stays native
if (window.gsap && window.ScrollTrigger && window.Lenis && !reduce) {
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ anchors: { offset: -70 } });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // Scroll-scrubbed image sequence. The files stay compressed in <img>; only a window of frames around the current
  // one is decoded, plus every 32nd frame for fast flings. A computer unpacks 30-60 Full HD frames a second, so the faster
  // the scroll, the sparser the frames it takes (every 2nd, 4th, 8th), always ahead of the movement. Neighbours are
  // cross-blended on every screen refresh, and the picture always comes to rest on one sharp frame.
  const band = (p, a, b, c, d) => Math.max(0, Math.min(1, (p - a) / (b - a), (d - p) / (d - c)));
  const show = (el, o, y) => { el.style.opacity = o; el.style.visibility = o < 0.02 ? 'hidden' : 'visible'; el.style.transform = `translateY(${y}px)`; };
  function scrubSequence(section, dir, caps, files, fx) {
    const step = innerWidth < 860 ? 2 : 1, N = Math.floor((files - 1) / step) + 1, AHEAD = 12, KEY = 32;
    const cv = section.querySelector('canvas.seq'), ctx = cv.getContext('2d', { alpha: false });
    const imgs = new Array(N).fill(null), ready = new Array(N).fill(null), busy = new Set(), missing = new Set();
    let pos = 0, target = 0, shown = -1, centre = 0, vis = true, started = false, dirty = false, moved = 0, speed = 0, stride = 1;
    // <img>, not fetch(): the page must also work when opened straight from disk (file://)
    // Download: every 16th frame first, so the whole turn moves within a second even on a slow line, then every 4th,
    // then whatever is nearest to the reader. Eight at a time; one by one the picture stood still on a first visit.
    const asked = new Set(); let all = false;
    function fetchNext() {
      let i = -1;
      for (const k of [16, 4]) for (let j = 0; j < N && i < 0; j += k) if (!asked.has(j)) i = j;
      for (let d = 0; d < N && i < 0; d++) i = [centre + d, centre - d].find(j => j >= 0 && j < N && !asked.has(j)) ?? -1;
      if (i < 0 || (!all && i % 16)) return;
      asked.add(i);
      const im = new Image();
      im.onload = () => { imgs[i] = im; pump(); fetchNext(); };
      im.onerror = fetchNext;
      im.src = `${dir}/f${String(i * step + 1).padStart(3, '0')}.webp`;
    }
    const fetchAll = () => { for (let n = 0; n < 8; n++) fetchNext(); };
    // decode() works off the main thread; createImageBitmap() here blocked it for 11 ms a frame.
    // Three at a time, only files that have arrived.
    const keep = i => i % KEY === 0 || Math.abs(i - centre) <= (i % stride ? AHEAD : Math.max(AHEAD, stride * 6));
    const waits = i => imgs[i] && keep(i) && !ready[i] && !busy.has(i) && !missing.has(i);
    async function pump() {
      if (busy.size >= 3 || !started) return;
      let next = -1;
      const dir = speed < 0 ? -stride : stride, from = (speed < 0 ? Math.ceil : Math.floor)(pos / stride) * stride, far = Math.max(AHEAD / stride, 6);
      for (let k = 0; k <= far && next < 0; k++) next = [from + k * dir, stride === 1 ? from - k * dir : -1].find(waits) ?? -1;
      if (next < 0) next = ready.findIndex((r, i) => i % KEY === 0 && waits(i));
      if (next < 0) return;
      busy.add(next); pump();
      try {
        const im = imgs[next]; await im.decode();
        ready[next] = keep(next) ? im : null; dirty = true;
        // reveal the canvas only once it has something to show, never as an empty black box
        if (ready[next] && !section.classList.contains('is-ready')) { fit(); section.classList.add('is-ready'); }
      } catch (e) { ready[next] = null; missing.add(next); }
      busy.delete(next); pump();
    }
    function around(c) { centre = c; ready.forEach((r, i) => { if (r && !keep(i)) ready[i] = null; }); pump(); }
    function paint(im, alpha) {
      const W = cv.width, H = cv.height, s = Math.max(W / im.naturalWidth, H / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
      ctx.globalAlpha = alpha;
      // keep the subject (fx of the way across the frame) in view on narrow screens
      ctx.drawImage(im, Math.min(0, Math.max(W - w, W / 2 - fx * w)), (H - h) / 2, w, h);
    }
    function draw() {
      shown = pos; dirty = false;
      let a = Math.floor(pos), b = a + 1;
      while (a >= 0 && !ready[a]) a--;
      while (b < N && !ready[b]) b++;
      if (a < 0 && b >= N) return;
      // blend only close frames: far apart they would show as a double image
      if (a >= 0 && b < N && b - a <= 8) { const f = (pos - a) / (b - a); paint(ready[a], 1); if (f > 0.02) paint(ready[b], f); }
      else paint(ready[a < 0 || (b < N && b - pos < pos - a) ? b : a], 1);
    }
    function fit() { cv.width = innerWidth; cv.height = innerHeight; draw(); }
    section.classList.add('is-scrub');
    addEventListener('resize', fit);
    // the first rough set (1.5 MB) comes once the page itself has loaded, the rest when the reader is two screens away
    if (document.readyState === 'complete') fetchAll(); else addEventListener('load', fetchAll);
    new IntersectionObserver(e => {
      if (!e[0].isIntersecting || started) return;
      started = all = true; around(Math.round(target)); fetchAll();
    }, { rootMargin: '200% 0px' }).observe(section);
    new IntersectionObserver(e => { vis = e[0].isIntersecting; }).observe(section);
    gsap.ticker.add((t, dt) => {
      if (!vis || !started || !dt) return;
      // follow the scroll exactly while it moves; whole-frame steps made a slow scroll stutter. Settle on a sharp frame after it stops.
      if (performance.now() - moved > 160) target = Math.round(target);
      const was = pos;
      pos += (target - pos) * (1 - Math.exp(-dt / 110));
      speed += ((pos - was) / dt * 1000 - speed) * 0.2; // frames a second
      const v = Math.abs(speed), s = v < 24 ? 1 : v < 60 ? 2 : v < 140 ? 4 : 8;
      if (s !== stride) { stride = s; pump(); }
      if (Math.abs(target - pos) < 0.01) pos = target;
      if (Math.round(pos) !== centre) around(Math.round(pos));
      if (pos !== shown || dirty) draw();
    });
    ScrollTrigger.create({ trigger: section, start: 'top 70%', end: 'bottom bottom', onUpdate: s => {
      const p = s.progress; target = p * (N - 1); moved = performance.now();
      caps.forEach(c => show(c.el, band(p, ...c.band), c.y ? c.y(p) : 0));
    } });
  }
  const hero = document.querySelector('.hero'), night = document.querySelector('.night');
  scrubSequence(night, 'assets/evening', [{ el: night.querySelector('.night__title'), band: [0.25, 0.55, 2, 3], y: p => Math.max(0, 0.55 - p) * 120 }], 400, 0.63);
  embers(hero.querySelector('.hero__embers'), { count: 60 });
  embers(document.querySelector('.book__embers'), { seed: 1407, count: 50, rise: 30 });

  // hero depth: on scroll the plates leave at their own speeds and the dish turns (the entrance itself is CSS)
  const out = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };
  gsap.to('.hero__plate', { rotate: 75, ease: 'none', scrollTrigger: out, immediateRender: false });
  gsap.utils.toArray('[data-depth]').forEach(el => gsap.to(el, { y: () => el.dataset.depth * innerHeight, ease: 'none', scrollTrigger: { ...out, invalidateOnRefresh: true } }));
  gsap.to('.hero__title span', { y: () => innerHeight * 0.2, ease: 'none', scrollTrigger: out });

  // the hearth in the hall burns only while it is on screen; the still photo stays underneath
  const flames = document.querySelector('.hall__fire');
  new IntersectionObserver(e => { if (e[0].isIntersecting) flames.play().catch(() => {}); else flames.pause(); }).observe(flames);

  gsap.utils.toArray('[data-para]').forEach(img => gsap.fromTo(img, { yPercent: -6 }, { yPercent: 6, ease: 'none',
    scrollTrigger: { trigger: img.closest('section'), start: 'top bottom', end: 'bottom top', scrub: true } }));

  // fire: the next photograph wipes up over the last one while the screen is held
  const fire = document.querySelector('.fire');
  fire.classList.add('is-pinned');
  // refreshPriority: pins are measured first, top to bottom, so everything below them knows its real position
  const tl = gsap.timeline({ scrollTrigger: { refreshPriority: 2, trigger: fire, start: 'top top', end: '+=220%', pin: true, scrub: 0.6 } });
  gsap.utils.toArray('.fire__panel').slice(1).forEach(p => {
    tl.fromTo(p, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', ease: 'none', duration: 1 }, '+=0.35')
      .fromTo(p.firstElementChild, { scale: 1.18 }, { scale: 1, ease: 'none', duration: 1 }, '<');
  });
  tl.to({}, { duration: 0.35 });

  // set: on wide screens the five plates travel sideways, each rolling as it goes
  gsap.matchMedia().add('(min-width: 861px)', () => {
    const set = document.querySelector('.set'), track = set.querySelector('.set__track');
    set.classList.add('is-pinned');
    const run = () => track.scrollWidth - innerWidth;
    const move = gsap.to(track, { x: () => -run(), ease: 'none',
      scrollTrigger: { refreshPriority: 1, trigger: set, start: 'top top', end: () => '+=' + run(), pin: true, scrub: 0.6, invalidateOnRefresh: true } });
    gsap.utils.toArray('.course img').forEach(img => gsap.fromTo(img, { rotate: -50, scale: 0.8 }, { rotate: 20, scale: 1, ease: 'none',
      scrollTrigger: { trigger: img, containerAnimation: move, start: 'left right', end: 'right left', scrub: true } }));
    return () => set.classList.remove('is-pinned');
  });

  // section headings slide up inside a clip, once
  gsap.utils.toArray('.about h2, .menu h2, .bread h2, .banquets h2, .book h2').forEach(el => {
    el.innerHTML = `<span class="reveal-mask"><span class="reveal-line">${el.innerHTML}</span></span>`;
    gsap.fromTo(el.firstChild.firstChild, { yPercent: 105 }, { yPercent: 0, duration: 1, ease: 'power4.out', scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
  });
  // fonts and images change heights: measure again once they are in
  document.fonts.ready.then(() => ScrollTrigger.refresh());
  addEventListener('load', () => ScrollTrigger.refresh());
}

// the bar is clear over the hero and solid once the page moves
const nav = document.querySelector('.nav');
const solid = () => nav.classList.toggle('is-solid', scrollY > 40);
addEventListener('scroll', solid, { passive: true });
solid();

// menu tabs (WAI-ARIA tabs: arrows move, panel and photo follow)
const tabs = [...document.querySelectorAll('[role="tab"]')];
const photos = [...document.querySelectorAll('.menu__photo img')];
function select(i, focus) {
  tabs.forEach((t, k) => {
    const on = k === i;
    t.setAttribute('aria-selected', on);
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    photos[k].classList.toggle('is-on', on);
  });
  if (focus) tabs[i].focus();
}
tabs.forEach((t, k) => {
  t.addEventListener('click', () => select(k));
  t.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); select((k + d + tabs.length) % tabs.length, true); }
  });
});

// booking: checks fields; the concept has no backend, so it says what it would send
const form = document.querySelector('.form');
const status = form.querySelector('.status');
const date = form.querySelector('#f-date');
// tables are booked for this week and the next one only: today through next Sunday
const now = new Date(), weekday = (now.getDay() + 6) % 7;   // Monday = 0
for (const [label, from, to] of [['Эта неделя', 0, 6 - weekday], ['Следующая неделя', 7 - weekday, 13 - weekday]]) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (let i = from; i <= to; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const day = d.toLocaleDateString('ru-RU', { weekday: 'short' }) + ' ' + d.getDate();
    group.append(new Option(i === 0 ? 'Сегодня, ' + day : i === 1 ? 'Завтра, ' + day : day[0].toUpperCase() + day.slice(1), i));
  }
  date.append(group);
}
if (now.getHours() >= 21) date.value = 1;
form.addEventListener('submit', e => {
  e.preventDefault();
  const checks = {
    'f-name': v => v.trim() !== '',
    'f-phone': v => v.replace(/\D/g, '').length >= 10,
    'f-time': v => date.value !== '0' || parseInt(v) > new Date().getHours()
  };
  const bad = Object.entries(checks).filter(([id, ok]) => {
    const f = form.querySelector('#' + id), fail = !ok(f.value);
    f.setAttribute('aria-invalid', fail);
    return fail;
  }).map(([id]) => form.querySelector('#' + id));
  if (bad.length) {
    const names = bad.map(f => form.querySelector(`label[for="${f.id}"]`).textContent.toLowerCase());
    status.textContent = 'Проверьте: ' + names.join(', ') + '.';
    bad[0].focus();
    return;
  }
  status.textContent = `Заявка: ${date.selectedOptions[0].text}, ${form.time.value}, гостей ${form.guests.value}. Перезвоним, чтобы подтвердить.`;
  form.querySelector('button').disabled = true;
});
