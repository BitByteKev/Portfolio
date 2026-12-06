/* ═══════════════════════════════════════════════════════════════
   KC DIGITAL — SIGNAL
   Three.js particle monogram + scroll choreography
   ═══════════════════════════════════════════════════════════════ */

const q  = (s, el = document) => el.querySelector(s);
const qa = (s, el = document) => Array.from(el.querySelectorAll(s));
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = window.matchMedia('(hover: none)').matches;

/* ── Custom cursor — comet trail ───────────────────────────────── */
function initCursor() {
  const cursor = q('#cursor');
  const trail = q('#cursor-trail');
  if (!cursor || isTouch) {
    document.body.classList.add('no-cursor');
    if (trail) trail.style.display = 'none';
    return;
  }
  let x = innerWidth / 2, y = innerHeight / 2, tx = x, ty = y;
  let hot = false;
  const pts = [];
  const TRAIL = 30;

  let ctx = null, dpr = 1;
  if (trail) {
    ctx = trail.getContext('2d');
    const size = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      trail.width = Math.floor(innerWidth * dpr);
      trail.height = Math.floor(innerHeight * dpr);
      trail.style.width = innerWidth + 'px';
      trail.style.height = innerHeight + 'px';
    };
    size();
    addEventListener('resize', size);
  }

  addEventListener('mousemove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });

  (function loop() {
    x += (tx - x) * 0.28; y += (ty - y) * 0.28;
    cursor.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;

    if (ctx) {
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(x - last.x, y - last.y) > 1.5) {
        pts.push({ x, y });
        if (pts.length > TRAIL) pts.shift();
      } else if (pts.length) {
        pts.shift();
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const col = hot ? '242,237,223' : '18,224,135';
      if (pts.length > 1) {
        const a = pts[0], b = pts[pts.length - 1];
        const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
        g.addColorStop(0, `rgba(${col},0)`);
        g.addColorStop(0.7, `rgba(${col},0.28)`);
        g.addColorStop(1, `rgba(${col},0.62)`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) / 2;
          const my = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // bright core
        ctx.strokeStyle = `rgba(${col},0.8)`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    requestAnimationFrame(loop);
  })();

  qa('a,button,.work-card,.magnetic').forEach((el) => {
    el.addEventListener('mouseenter', () => { hot = true; document.body.classList.add('cursor-hot'); });
    el.addEventListener('mouseleave', () => { hot = false; document.body.classList.remove('cursor-hot'); });
  });
  addEventListener('mouseleave', () => (cursor.style.opacity = '0'));
  addEventListener('mouseenter', () => (cursor.style.opacity = '1'));
}

/* ── Magnetic buttons ──────────────────────────────────────────── */
function initMagnetic() {
  if (isTouch) return;
  qa('.magnetic').forEach((el) => {
    el.addEventListener('mousemove', (e) => {
      const r = el.getBoundingClientRect();
      const mx = e.clientX - r.left - r.width / 2;
      const my = e.clientY - r.top - r.height / 2;
      el.style.transform = `translate(${mx * 0.22}px,${my * 0.3}px)`;
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    });
    el.addEventListener('mouseleave', () => { el.style.transform = ''; });
  });
}

/* ── 3D tilt on work cards ─────────────────────────────────────── */
function initTilt() {
  if (isTouch) return;
  qa('.work-card').forEach((card) => {
    const img = q('img', card);
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${py * -6}deg) rotateY(${px * 9}deg) translateY(-5px)`;
      if (img) img.style.transform = `scale(1.14) translate(${px * 12}px,${py * 12}px)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
      if (img) img.style.transform = '';
    });
  });
}

/* ── Smooth scroll (Lenis) ─────────────────────────────────────── */
let lenis = null;
function initLenis() {
  if (reduce || !window.Lenis) return;
  lenis = new window.Lenis({ duration: 1.15, smoothWheel: true, smoothTouch: false });
  window.__lenis = lenis;
  lenis.on('scroll', () => { if (window.ScrollTrigger) window.ScrollTrigger.update(); });
  if (window.gsap) {
    window.gsap.ticker.add((t) => lenis.raf(t * 1000));
    window.gsap.ticker.lagSmoothing(0);
  } else {
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
}

function initAnchors() {
  qa('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const href = a.getAttribute('href');
      if (!href || href.length < 2) return;
      const target = q(href);
      if (!target) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { offset: -8, duration: 1.2 });
      else target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
}

function initMenu() {
  const btn = q('#menu-btn');
  const menu = q('#mobile-menu');
  if (!btn || !menu) return;
  const close = () => {
    menu.classList.remove('open');
    menu.setAttribute('aria-hidden', 'true');
    btn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  };
  btn.addEventListener('click', () => {
    const open = !menu.classList.contains('open');
    menu.classList.toggle('open', open);
    menu.setAttribute('aria-hidden', String(!open));
    btn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  });
  qa('a', menu).forEach((a) => a.addEventListener('click', close));
}

/* ── Scroll reveal + hero lines ────────────────────────────────── */
function initScrollAnimations() {
  if (reduce || !window.gsap) return;
  if (new URLSearchParams(location.search).has('noreveal')) return;
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);

  qa('.reveal').forEach((el) => {
    gsap.from(el, {
      y: 46, opacity: 0, duration: 1.05, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });

  // parallax drift on section headings
  qa('[data-parallax]').forEach((el) => {
    const amt = parseFloat(el.getAttribute('data-parallax')) || 40;
    gsap.to(el, {
      y: -amt, ease: 'none',
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });
}

/* ── Preloader ─────────────────────────────────────────────────── */
function runLoader() {
  const loader = q('#loader');
  const root = document.documentElement;
  if (!loader || !root.classList.contains('loading')) return Promise.resolve();

  const numEl = q('#loader .l-count span');
  const bar = q('#loader .l-bar i');
  const dur = 1600;
  const t0 = performance.now();

  return new Promise((resolve) => {
    function step(now) {
      const p = Math.min((now - t0) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      if (numEl) numEl.textContent = String(Math.round(eased * 100));
      if (bar) bar.style.transform = `scaleX(${eased})`;
      if (p < 1) { requestAnimationFrame(step); }
      else {
        setTimeout(() => {
          loader.classList.add('done');
          setTimeout(() => { root.classList.remove('loading'); resolve(); }, 650);
        }, 220);
      }
    }
    requestAnimationFrame(step);
  });
}

function initHeroVideo() {
  const v = q('#hero-video');
  if (!v) return null;
  const show = () => v.classList.add('ready');
  if (reduce) { try { v.pause(); v.removeAttribute('autoplay'); } catch (e) {} show(); return null; }
  v.addEventListener('canplay', show, { once: true });
  setTimeout(show, 2500);
  const p = v.play(); if (p && p.catch) p.catch(() => {});
  return null;
}

/* ── Boot ──────────────────────────────────────────────────────── */
function onReady(three) {
  document.body.classList.add('ready');
  if (three) three.start();

  if (!reduce && window.gsap) {
    const { gsap } = window;
    gsap.from('.hero-title .line > span', { yPercent: 102, duration: 1.15, ease: 'power4.out', stagger: 0.09, delay: 0.05 });
    gsap.from('.hero-eyebrow, .hero-status, .hero-sub, .hero-actions, .scroll-cue', {
      y: 22, opacity: 0, duration: 1, ease: 'power3.out', stagger: 0.08, delay: 0.35,
    });
    if (window.ScrollTrigger) setTimeout(() => window.ScrollTrigger.refresh(), 200);
  }
}

function boot() {
  initCursor();
  initMagnetic();
  initTilt();
  initLenis();
  initAnchors();
  initMenu();
  const three = initHeroVideo();
  initScrollAnimations();
  runLoader().then(() => onReady(three));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
