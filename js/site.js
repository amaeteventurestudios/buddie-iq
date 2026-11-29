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
