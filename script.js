const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// smooth wheel scroll; touch stays native
if (window.Lenis && !reduce) new Lenis({ autoRaf: true, anchors: { offset: -70 } });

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
date.min = new Date().toISOString().slice(0, 10);
form.addEventListener('submit', e => {
  e.preventDefault();
  const checks = {
    'f-name': v => v.trim() !== '',
    'f-phone': v => v.replace(/\D/g, '').length >= 10,
    'f-date': v => v !== '' && v >= date.min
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
  const d = new Date(date.value + 'T12:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  status.textContent = `Заявка: ${d}, ${form.time.value}, гостей ${form.guests.value}. Перезвоним, чтобы подтвердить.`;
  form.querySelector('button').disabled = true;
});
