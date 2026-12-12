// Project circular cross sections of a trefoil onto the canvas.
const hero = document.querySelector('#hero');
const canvas = hero.querySelector('canvas');
const pen = canvas.getContext('2d');
const button = hero.querySelector('.motion');
const copy = hero.querySelector('.copy');
const photos = [...document.querySelectorAll('.pcard-media img, .meet-kevin img')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const {sin, cos, PI} = Math;
let paused = reduced.matches;
let frame, time = 0, previous = 0, x = 0, y = 0, targetX = 0, targetY = 0;

function draw(scroll) {
  const pitch = .33 + .19 * sin(time * .38) + y * .35 + scroll * .85;
  const yaw = -.35 + .25 * sin(time * .31) + x * .48;
  const angle = -.44 + .12 * sin(time * .47) - scroll * .6;
  function point(t) {
    const a = sin(t) + 2*sin(2*t);
    const b = cos(t) - 2*cos(2*t);
    const c = -sin(3*t);
    const u = a*cos(yaw) + c*sin(yaw);
    const w = c*cos(yaw) - a*sin(yaw);
    const v = b*cos(pitch) - w*sin(pitch);
    return [u*cos(angle)-v*sin(angle), u*sin(angle)+v*cos(angle), b*sin(pitch)+w*cos(pitch)];
  }
  const size = canvas.width;
  pen.setTransform(1,0,0,1,0,0);
  pen.clearRect(0,0,size,size);
  pen.translate(size*(.5+x*.032),size*(.492+y*.03+scroll*.24));
  pen.scale(size/9.1,size/9.1);
  pen.globalCompositeOperation = 'lighter';
  pen.lineWidth = .012;
  const count = 440;
  for (let i=0; i<count; i++) {
    const t = i*2*PI/count;
    const [a,b,c] = point(t);
    const [u,v,w] = point(t+.001);
    const tilt = Math.abs(w-c)/Math.hypot(u-a,v-b,w-c);
    const rotation = Math.atan2(v-b,u-a);
    const radius = .76+.09*sin(3*t+time*.5);
    const glow = .54 + .21*c;
    pen.strokeStyle = 'rgba(20,255,150,'+glow+')';
    pen.beginPath();
    pen.ellipse(a,b,radius*tilt,radius,rotation,0,2*PI);
    pen.stroke();
  }
}

let lastScroll;
function render(now) {
  frame = null;
  const box = hero.getBoundingClientRect();
  if (box.bottom > 0) {
    const dt = Math.min(50,now-previous);
    previous = now;
    if (!paused) {
      time += dt/1000;
      x += (targetX-x)*dt*.007;
      y += (targetY-y)*dt*.007;
    }
    const progress = paused ? 0 : Math.max(0,-box.top/box.height);
    copy.style.transform = 'translateY('+progress*box.height*.09+'px)';
    draw(progress);
    if (!paused) schedule();
  }
  if (lastScroll === scrollY) return;
  lastScroll = scrollY;
  for (const img of photos) {
    const rect = img.parentElement.getBoundingClientRect();
    if (rect.top > innerHeight || rect.bottom < 0) continue;
    const offset = (innerHeight-rect.top)/(innerHeight+rect.height)-.5;
    img.style.setProperty('--travel', (paused ? 0 : offset*9)+'%');
  }
}
function schedule() {
  if (frame == null) frame = requestAnimationFrame(render);
}
function resize() {
  lastScroll = null;
  canvas.width = canvas.height = Math.min(1600,canvas.clientWidth*Math.max(1.5,devicePixelRatio));
  schedule();
}
function setMotion(stop) {
  lastScroll = null;
  paused = stop;
  button.classList.toggle('paused',paused);
  button.dataset.i18nAria = paused ? 'studio.play' : 'studio.pause';
  button.setAttribute('aria-label',window.I18N[getLang()][button.dataset.i18nAria]);
  schedule();
}
hero.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  targetX = e.clientX/innerWidth-.5;
  targetY = e.clientY/innerHeight-.5;
});
hero.addEventListener('pointerleave', () => { targetX = targetY = 0; });
button.hidden = false;
button.addEventListener('click', () => setMotion(!paused));
reduced.addEventListener('change', () => setMotion(reduced.matches));
window.addEventListener('resize', resize);
window.addEventListener('scroll',schedule,{passive:true});
document.fonts.ready.then(resize);
resize();
setMotion(paused);
