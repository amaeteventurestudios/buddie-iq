// Buddie IQ site behaviour: menu, bar, reveals, hero film. No third-party code.
const bar = document.getElementById('bar');
const menu = document.getElementById('menu');
const links = document.getElementById('links');

const onScroll = () => bar.classList.toggle('solid', window.scrollY > 40);
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });

menu.addEventListener('click', () => {
  const open = links.classList.toggle('open');
  bar.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});
links.addEventListener('click', (e) => {
  if (e.target.closest('a')) { links.classList.remove('open'); bar.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); }
});

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// split statement into words that light up as it scrolls into view
for (const el of document.querySelectorAll('[data-words]')) {
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(part); continue; }
          const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.append(s);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1) walk(child);
    }
  };
  walk(el);
  const words = [...el.querySelectorAll('.w')];
  const light = () => {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    const k = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
    const n = Math.round(k * words.length);
    words.forEach((w, i) => w.classList.toggle('on', i < n));
  };
  if (reduce) words.forEach((w) => w.classList.add('on'));
  else { light(); window.addEventListener('scroll', light, { passive: true }); }
}

// reveal on scroll
const io = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
for (const el of document.querySelectorAll('[data-reveal]')) io.observe(el);

// hero film: still frame for reduced motion, otherwise play while visible
const film = document.getElementById('hero-film');
if (film) {
  if (reduce) { film.removeAttribute('autoplay'); film.pause(); }
  else {
    const fio = new IntersectionObserver(([e]) => { if (e.isIntersecting) film.play().catch(() => {}); else film.pause(); });
    fio.observe(film);
  }
}

// films further down: load when near, play while visible
const lazyFilm = (video) => {
  let loaded = false;
  const load = () => {
    if (loaded) return; loaded = true;
    if (video.dataset.src) video.src = video.dataset.src;
    for (const s of video.querySelectorAll('source[data-src]')) s.src = s.dataset.src;
    video.load();
  };
  const vio = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { load(); if (!reduce) video.play().catch(() => {}); }
    else if (loaded) video.pause();
  }, { rootMargin: '200px 0px' });
  vio.observe(video);
};
for (const v of document.querySelectorAll('.clip video, #floor-film')) lazyFilm(v);
const cio = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) { for (const c of e.target.querySelectorAll('[data-clip]')) c.classList.add('in'); cio.unobserve(e.target); }
}, { threshold: 0.15 });
for (const el of document.querySelectorAll('.reel')) cio.observe(el);

// the floor film grows from an inset card to full width as it comes in
const grow = document.querySelector('[data-grow]');
if (grow && !reduce) {
  const g = () => {
    const r = grow.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, (window.innerHeight - r.top) / (window.innerHeight * 0.8)));
    grow.style.setProperty('--g', k.toFixed(3));
  };
  g(); window.addEventListener('scroll', g, { passive: true }); window.addEventListener('resize', g);
}

// probe cutaway: 96 rendered frames scrubbed by scroll
const cut = document.querySelector('.cut');
const canvas = document.getElementById('cut-canvas');
const saveData = !!(navigator.connection && navigator.connection.saveData);
if (cut && saveData) cut.classList.add('lite'); // "use less data": show the still, skip the 96 frames
if (cut && canvas && !reduce && !saveData) {
  const N = 96;
  const ctx = canvas.getContext('2d');
  const frames = new Array(N);
  let want = 0, shown = -1, started = false, failed = 0;
  const steps = [...cut.querySelectorAll('.cut-steps li')];
  const draw = () => {
    const ok = (j) => frames[j] && frames[j].complete && frames[j].naturalWidth;
    let i = want;
    while (i > 0 && !ok(i)) i--;
    if (!ok(i)) { i = want; while (i < N - 1 && !ok(i)) i++; } // frame 0 missing: use the next one that loaded
    const f = frames[i];
    if (f && f.complete && f.naturalWidth && i !== shown) { ctx.drawImage(f, 0, 0, canvas.width, canvas.height); shown = i; }
  };
  const load = () => {
    if (started) return; started = true;
    const order = [0, 95, 48, 24, 72];
    for (let i = 0; i < N; i += 1) if (!order.includes(i)) order.push(i);
    for (const i of order) {
      const img = new Image();
      img.decoding = 'async';
      img.src = `/media/cut/${String(i).padStart(3, '0')}.webp`;
      img.onload = () => { if (Math.abs(i - want) < 3 || shown < 0) { shown = -1; draw(); } };
      img.onerror = () => { if (++failed > N / 2 && shown < 0) cut.classList.add('lite'); }; // frames not reaching us: show the still
      frames[i] = img;
    }
  };
  const bounds = [0, 0.36, 0.62, 1];
  const onScroll = () => {
    const r = cut.getBoundingClientRect();
    if (r.top < window.innerHeight * 2) load();
    const k = Math.min(1, Math.max(0, -r.top / (r.height - window.innerHeight)));
    want = Math.round(k * (N - 1));
    steps.forEach((li, i) => {
      const p = Math.min(1, Math.max(0, (k - bounds[i]) / (bounds[i + 1] - bounds[i])));
      li.style.setProperty('--p', p.toFixed(3));
      li.classList.toggle('on', k >= bounds[i] && (k < bounds[i + 1] || i === steps.length - 1));
    });
    requestAnimationFrame(draw);
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
}
