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

// smooth wheel scroll on one loop with GSAP; touch stays native
if (window.gsap && window.ScrollTrigger && window.Lenis && !reduce) {
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ anchors: { offset: -70 } });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  const hero = document.querySelector('.hero');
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
  gsap.utils.toArray('.about h2, .menu h2, .bread h2, .banquets h2, .street h2, .book h2').forEach(el => {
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
