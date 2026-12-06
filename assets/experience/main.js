/* ═══════════════════════════════════════════════════════════════
   KC DIGITAL — SIGNAL
   Three.js particle monogram + scroll choreography
   ═══════════════════════════════════════════════════════════════ */
import * as THREE from '../vendor/three.module.js';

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

/* ── Three.js scene ────────────────────────────────────────────── */
function initThree() {
  const canvas = q('#gl');
  const debugMorph = new URLSearchParams(location.search).has('morph');
  if (!canvas || reduce) { document.body.classList.add('no-gl'); return null; }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('WebGL unavailable', err);
    document.body.classList.add('no-gl');
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearAlpha(0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(0, 0, 6);

  const pointer = new THREE.Vector2(0, 0);
  const pointerTarget = new THREE.Vector2(0, 0);

  addEventListener('mousemove', (e) => {
    pointerTarget.x = (e.clientX / innerWidth) * 2 - 1;
    pointerTarget.y = -((e.clientY / innerHeight) * 2 - 1);
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    const t = e.touches[0]; if (!t) return;
    pointerTarget.x = (t.clientX / innerWidth) * 2 - 1;
    pointerTarget.y = -((t.clientY / innerHeight) * 2 - 1);
  }, { passive: true });

  /* Ambient field */
  const ambientCount = isTouch ? 5000 : 15000;
  const aGeo = new THREE.BufferGeometry();
  const aPos = new Float32Array(ambientCount * 3);
  const aRand = new Float32Array(ambientCount);
  const aScale = new Float32Array(ambientCount);
  for (let i = 0; i < ambientCount; i++) {
    const r = 7 + Math.random() * 15;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    aPos[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
    aPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.72;
    aPos[i * 3 + 2] = r * Math.cos(phi);
    aRand[i] = Math.random();
    aScale[i] = Math.random();
  }
  aGeo.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
  aGeo.setAttribute('aRand', new THREE.BufferAttribute(aRand, 1));
  aGeo.setAttribute('aScale', new THREE.BufferAttribute(aScale, 1));

  const ambientMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: pointer },
      uScroll: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uColorA: { value: new THREE.Color('#12e087') },
      uColorB: { value: new THREE.Color('#3a6b7a') },
    },
    vertexShader: /* glsl */`
      uniform float uTime, uScroll, uPixelRatio;
      uniform vec2 uPointer;
      attribute float aRand, aScale;
      varying float vRand;
      void main(){
        vRand = aRand;
        vec3 p = position;
        float t = uTime * 0.14;
        p.x += sin(t + aRand*6.2831 + p.y*0.35) * 0.45;
        p.y += cos(t*1.13 + aRand*6.2831 + p.x*0.35) * 0.45;
        p.z += sin(t*0.87 + aRand*6.2831) * 0.45;
        p.x += uPointer.x * (0.8 + aRand*0.9);
        p.y += uPointer.y * (0.8 + aRand*0.9);
        p.z += uScroll * (2.0 + aRand*4.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float sz = (0.5 + aScale) * uPixelRatio * 34.0;
        gl_PointSize = clamp(sz / -mv.z, 1.0, 26.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColorA, uColorB;
      varying float vRand;
      void main(){
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.0, d);
        vec3 col = mix(uColorB, uColorA, vRand);
        gl_FragColor = vec4(col, a * 0.82);
      }`,
  });
  const ambient = new THREE.Points(aGeo, ambientMat);
  scene.add(ambient);

  /* Monogram "KC" point cloud */
  function sampleMonogram(maxPts) {
    const W = 1000, H = 520;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 460px "Arial Black", Arial, sans-serif';
    ctx.fillText('KC', W / 2, H / 2 + 24);
    const data = ctx.getImageData(0, 0, W, H).data;
    const pts = [];
    const step = 3;
    for (let y = 0; y < H; y += step) {
      for (let x = 0; x < W; x += step) {
        if (data[(y * W + x) * 4 + 3] > 140) pts.push([x, y]);
      }
    }
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const [x, y] of pts) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    const spanY = Math.max(1, maxY - minY);
    const scale = 2.6 / spanY;
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;

    let chosen = pts;
    if (pts.length > maxPts) {
      chosen = [];
      for (let i = 0; i < maxPts; i++) chosen.push(pts[(Math.random() * pts.length) | 0]);
    }
    const n = chosen.length;
    const start = new Float32Array(n * 3);
    const target = new Float32Array(n * 3);
    const rand = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const [x, y] = chosen[i];
      target[i * 3]     = (x - cx) * scale;
      target[i * 3 + 1] = -(y - cy) * scale;
      target[i * 3 + 2] = (Math.random() - 0.5) * 0.28;
      // start scattered on a sphere
      const r = 5 + Math.random() * 7;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      start[i * 3]     = r * Math.sin(ph) * Math.cos(th);
      start[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      start[i * 3 + 2] = r * Math.cos(ph);
      rand[i] = Math.random();
    }
    return { n, start, target, rand };
  }

  const mono = sampleMonogram(isTouch ? 1800 : 3400);
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute('position', new THREE.BufferAttribute(mono.target, 3));
  mGeo.setAttribute('aStart', new THREE.BufferAttribute(mono.start, 3));
  mGeo.setAttribute('aTarget', new THREE.BufferAttribute(mono.target, 3));
  mGeo.setAttribute('aRand', new THREE.BufferAttribute(mono.rand, 1));

  const monoMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uMorph: { value: 0 }, uScroll: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uPointer: { value: pointer },
      uColorA: { value: new THREE.Color('#12e087') },
      uColorB: { value: new THREE.Color('#f2eddf') },
    },
    vertexShader: /* glsl */`
      uniform float uTime, uMorph, uScroll, uPixelRatio;
      uniform vec2 uPointer;
      attribute vec3 aStart, aTarget;
      attribute float aRand;
      varying float vRand;
      void main(){
        vRand = aRand;
        vec3 p = mix(aStart, aTarget, uMorph);
        p.x += sin(uTime*0.9 + aRand*6.2831) * 0.035;
        p.y += cos(uTime*1.1 + aRand*6.2831) * 0.035;
        p.x += uPointer.x * 0.28 * (0.4 + aRand);
        p.y += uPointer.y * 0.28 * (0.4 + aRand);
        p += normalize(p + 0.0001) * uScroll * 3.0 * (0.35 + aRand);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float sz = (0.55 + aRand * 1.1) * uPixelRatio * 30.0;
        gl_PointSize = clamp(sz / -mv.z, 1.0, 12.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColorA, uColorB;
      varying float vRand;
      void main(){
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.04, d);
        vec3 col = mix(uColorB, uColorA, vRand * 0.9 + 0.1);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const monoPoints = new THREE.Points(mGeo, monoMat);
  monoPoints.position.y = 1.35;
  monoPoints.scale.setScalar(0.9);
  scene.add(monoPoints);
  if (debugMorph) console.log('[signal] monogram points =', mono.n);

  /* Loop */
  const clock = new THREE.Clock();
  let started = debugMorph;
  let morph = debugMorph ? 1 : 0;
  const heroH = () => window.innerHeight;

  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    ambientMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    monoMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    const mobile = innerWidth < 760;
    monoPoints.scale.setScalar(mobile ? 0.52 : 0.9);
    monoPoints.position.y = mobile ? 1.2 : 1.35;
  }
  addEventListener('resize', resize);
  resize();

  function frame() {
    requestAnimationFrame(frame);
    if (document.hidden && !debugMorph) return;

    const t = clock.getElapsedTime();
    pointer.lerp(pointerTarget, 0.06);

    if (started && morph < 0.999) morph += (1 - morph) * 0.045;

    const scrollProg = Math.min(window.scrollY / (heroH() * 1.15), 1);

    ambientMat.uniforms.uTime.value = t;
    ambientMat.uniforms.uPointer.value = pointer;
    ambientMat.uniforms.uScroll.value = scrollProg;
    monoMat.uniforms.uTime.value = t;
    monoMat.uniforms.uMorph.value = morph;
    monoMat.uniforms.uScroll.value = scrollProg;
    monoMat.uniforms.uPointer.value = pointer;

    ambient.rotation.y = t * 0.02 + pointer.x * 0.12;
    ambient.rotation.x = pointer.y * 0.06;

    monoPoints.rotation.y = Math.sin(t * 0.2) * 0.12 + pointer.x * 0.16;
    monoPoints.rotation.x = -pointer.y * 0.12;

    camera.position.z = 6 + scrollProg * 3.5;
    camera.position.x = pointer.x * 0.25;
    camera.position.y = pointer.y * 0.18;

    canvas.style.opacity = String(Math.max(0.08, 1 - scrollProg * 0.95));

    // Skip GPU work once the hero is well past
    if (window.scrollY > heroH() * 1.6) return;

    renderer.render(scene, camera);
  }
  frame();

  return { start() { started = true; } };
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
  const three = initThree();
  initScrollAnimations();
  runLoader().then(() => onReady(three));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
