// Particle field and KC shaders from the original SIGNAL homepage.
const canvas = document.querySelector('.hero-art canvas');
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
let pending;

function loadScene() {
  if (motion.matches && !pending) {
    pending = import('./vendor/three.module.js').then(initScene).catch(() => {
      // The static monogram is already in the page.
    });
  }
}
motion.addEventListener('change', loadScene);
loadScene();

function initScene(THREE) {
  const art = canvas.parentElement;
  const hero = art.closest('.hero');
  const compact = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.4 : 1.8));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  const pointer = new THREE.Vector2();
  const pointerTarget = new THREE.Vector2();

  /* Ambient field */
  const ambientCount = compact ? 5000 : 15000;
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

  const mono = sampleMonogram(compact ? 1800 : 3400);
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
  scene.add(monoPoints);

  let visible = false;
  let frame = 0;
  let lastTime = 0;
  let elapsed = 0;
  function render(now) {
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0;
    lastTime = now;
    elapsed += dt;
    const scroll = Math.min(1, Math.max(0, -hero.getBoundingClientRect().top / innerHeight));
    pointer.lerp(pointerTarget, 1 - Math.exp(-6 * dt));
    ambientMat.uniforms.uTime.value = elapsed;
    ambientMat.uniforms.uScroll.value = scroll;
    monoMat.uniforms.uTime.value = elapsed;
    monoMat.uniforms.uMorph.value = 1 - Math.exp(-3.8 * elapsed);
    monoMat.uniforms.uScroll.value = scroll;
    ambient.rotation.y = elapsed * 0.02 + pointer.x * 0.12;
    ambient.rotation.x = pointer.y * 0.06;
    monoPoints.rotation.y = Math.sin(elapsed * 0.2) * 0.12 + pointer.x * 0.16;
    monoPoints.rotation.x = -pointer.y * 0.12;
    camera.position.set(pointer.x * 0.25, pointer.y * 0.18, 6 + scroll * 2.5);
    renderer.render(scene, camera);
    art.classList.add('has-particles');
    frame = requestAnimationFrame(render);
  }

  function sync() {
    if (visible && motion.matches && !document.hidden && !renderer.getContext().isContextLost()) {
      if (!frame) frame = requestAnimationFrame(render);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = 0;
    }
  }

  hero.addEventListener('pointermove', event => {
    const rect = hero.getBoundingClientRect();
    pointerTarget.set(2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height);
  }, { passive: true });
  hero.addEventListener('pointerleave', () => pointerTarget.set(0, 0));

  new ResizeObserver(() => {
    const { width, height } = art.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    monoPoints.scale.setScalar(Math.min(1.35, camera.aspect * 0.85));
  }).observe(art);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(art);
  canvas.addEventListener('webglcontextlost', () => {
    art.classList.remove('has-particles');
    sync();
  });
  canvas.addEventListener('webglcontextrestored', sync);
  document.addEventListener('visibilitychange', sync);
  motion.addEventListener('change', sync);
}
