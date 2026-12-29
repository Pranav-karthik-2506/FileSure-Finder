const root = document.documentElement;
const themeButton = document.querySelector('.theme-toggle');
const menuButton = document.querySelector('.menu-toggle');
const navigation = document.getElementById('site-navigation');
let backdrop = document.querySelector('.nav-backdrop');
if (!backdrop) {
  backdrop = document.createElement('div');
  backdrop.className = 'nav-backdrop';
  backdrop.hidden = true;
  document.body.append(backdrop);
}

function applyTheme(theme) {
  root.dataset.theme = theme;
  const dark = theme === 'dark';
  themeButton.textContent = dark ? '☀' : '☾';
  themeButton.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
}
applyTheme(root.dataset.theme || 'light');
document.querySelectorAll('.current-year').forEach(node => { node.textContent = String(new Date().getFullYear()); });
themeButton.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem('filesure-theme', next); } catch { /* Storage may be disabled. */ }
});

const hero = document.querySelector('.hero');
const heroPlus = hero?.querySelector('.hero-plus');
if (hero && heroPlus) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pointerInContent = true;
  let snapVersion = 0;
  const setPointer = (x, y, radius, inContent) => {
    const crossingContentBoundary = pointerInContent !== inContent;
    if (crossingContentBoundary) {
      pointerInContent = inContent;
      heroPlus.classList.add('hero-plus--snap');
      const version = ++snapVersion;
      requestAnimationFrame(() => {
        if (version === snapVersion) heroPlus.classList.remove('hero-plus--snap');
      });
    }
    heroPlus.style.setProperty('--plus-pointer-x', `${x}px`);
    heroPlus.style.setProperty('--plus-pointer-y', `${y}px`);
    heroPlus.style.setProperty('--plus-reveal-radius', `${radius}px`);
  };
  const clearReveal = () => {
    setPointer(-10000, -10000, 0, true);
  };
  let frame = 0;
  let lastEvent;
  const reveal = () => {
    frame = 0;
    const event = lastEvent;
    if (reducedMotion.matches || event.pointerType === 'touch') {
      clearReveal();
      return;
    }

    const heroRect = hero.getBoundingClientRect();
    const pointerX = event.clientX - heroRect.left;
    const pointerY = event.clientY - heroRect.top;
    const content = hero.querySelectorAll('.eyebrow, h1, .hero-copy, .search-panel, .search-help, .typeahead, .sample-note');
    const exclusions = [];

    content.forEach(element => {
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      exclusions.push({
        left: rect.left - heroRect.left - 12,
        top: rect.top - heroRect.top - 12,
        right: rect.right - heroRect.left + 12,
        bottom: rect.bottom - heroRect.top + 12
      });
    });

    if (exclusions.length) {
      const distances = exclusions.map(rect => {
        const dx = Math.max(rect.left - pointerX, 0, pointerX - rect.right);
        const dy = Math.max(rect.top - pointerY, 0, pointerY - rect.bottom);
        return Math.hypot(dx, dy);
      });
      const distanceFromContent = Math.min(...distances);
      if (distanceFromContent === 0) {
        setPointer(pointerX, pointerY, 0, true);
        return;
      }

      setPointer(pointerX, pointerY, Math.min(170, distanceFromContent), false);
      return;
    }

    setPointer(pointerX, pointerY, 170, false);
  };
  // Measure at most once per frame, however often the pointer moves.
  hero.addEventListener('pointermove', event => {
    lastEvent = event;
    frame ||= requestAnimationFrame(reveal);
  });
  hero.addEventListener('pointerleave', () => { cancelAnimationFrame(frame); frame = 0; clearReveal(); });
  reducedMotion.addEventListener('change', event => { if (event.matches) clearReveal(); });
}

function closeMenu(restoreFocus = false) {
  document.body.classList.remove('navigation-open');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'Open navigation');
  backdrop.hidden = true;
  if (restoreFocus) menuButton.focus();
}
menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') !== 'true';
  document.body.classList.toggle('navigation-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  backdrop.hidden = !open;
  if (open) navigation.querySelector('a')?.focus();
});
backdrop.addEventListener('click', () => closeMenu(true));
navigation.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') closeMenu(true); });
