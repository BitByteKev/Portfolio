// Use native scrolling to move from the code editor through the selected sites.
(() => {
  const hero = document.querySelector('#hero');
  const scene = hero.querySelector('.studio-scene');
  const display = scene.querySelector('.display');
  const prompt = scene.querySelector('[data-i18n="studio.scroll"]');
  const number = scene.querySelector('.project-number');
  const name = scene.querySelector('.project-name');
  const projects = [...document.querySelectorAll('#work .pcard')];
  if (!projects.length) return;
  const screens = [display.querySelector('.editor')];
  const header = document.querySelector('.unified-header');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const clamp = value => Math.max(0, Math.min(1, value));
  const twoDigits = value => String(value).padStart(2, '0');
  let start, distance, frame, previous;
  let active = 0;

  function prepareScreens() {
    hero.style.setProperty('--site-count', projects.length);
    for (const project of projects) {
      const link = project.querySelector('.pcard-media');
      const screen = link.cloneNode(false);
      screen.className = 'preview';
      screen.hidden = true;
      screen.setAttribute('aria-label', project.querySelector('.pcard-title').textContent);
      screen.dataset.host = new URL(link.href).hostname.replace(/^www\./, '');
      const screenshot = new Image();
      screenshot.alt = '';
      screenshot.src = link.querySelector('img').src;
      screen.append(screenshot);
      display.append(screen);
      screens.push(screen);
    }
  }

  function showCaption(index) {
    if (active === index) return;
    active = index;
    prompt.hidden = index > 0;
    number.textContent = index ? twoDigits(index) + ' / ' + twoDigits(projects.length) : '';
    name.textContent = index ? screens[index].getAttribute('aria-label') : '';
    if (index) name.href = screens[index].href;
    else name.removeAttribute('href');
  }

  function render() {
    frame = null;
    const progress = clamp((scrollY - start) / distance);
    if (previous === progress) return;
    previous = progress;
    scene.style.setProperty('--progress', progress);

    // Each step ends with the whole page in view. Scrolling back retraces the same path.
    const position = progress * projects.length;
    const current = Math.min(Math.floor(position), projects.length - 1);
    const t = clamp((position - current - .06) / .64);
    const reveal = t * t * (3 - 2 * t);
    screens.forEach((screen, index) => {
      const outgoing = index === current && reveal < 1;
      const incoming = index === current + 1 && reveal > 0;
      const hidden = !incoming && !outgoing;
      if (screen.hidden !== hidden) screen.hidden = hidden;
      if (hidden) return;
      // The outgoing page moves behind the new one at a fraction of its speed.
      const offset = incoming ? (1 - reveal) * 100 : -28 * reveal;
      screen.style.transform = 'translate3d(0,' + offset + '%,0)';
      screen.style.opacity = incoming ? 1 : 1 - .3 * reveal;
    });
    showCaption(reveal < .5 ? current : current + 1);
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function measure() {
    if (!motion.matches) return;
    // Let the heading scroll past first if the whole scene cannot fit.
    const top = Math.min(header.offsetHeight, innerHeight - scene.offsetHeight);
    start = hero.getBoundingClientRect().top + scrollY - top;
    distance = Math.max(1, hero.offsetHeight - scene.offsetHeight);
    scene.style.top = top + 'px';
    schedule();
  }

  function configure() {
    if (motion.matches) {
      if (screens.length === 1) prepareScreens();
      hero.classList.add('parallax');
      window.addEventListener('scroll', schedule, { passive: true });
      measure();
    } else {
      hero.classList.remove('parallax');
      window.removeEventListener('scroll', schedule);
      cancelAnimationFrame(frame);
      frame = previous = null;
      scene.style.removeProperty('--progress');
      scene.style.removeProperty('top');
    }
  }

  motion.addEventListener('change', configure);
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  new ResizeObserver(measure).observe(hero);
  configure();
})();
