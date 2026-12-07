// Scroll controls the images. Pointer tilt acts on their containing window.
(() => {
  const gallery = document.querySelector('[data-project-gallery]');
  if (!gallery) return;

  const cards = Array.from(gallery.children);
  const chapters = cards.map(card => ({
    card,
    media: card.querySelector('.pcard-media, .project-image'),
    title: card.querySelector('h3'),
    link: card.matches('a') ? card : card.querySelector('a[href]')
  }));
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const enoughHeight = matchMedia('(min-height: 520px)');
  const stacked = matchMedia('(max-width: 900px)');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  let preview;
  let slides;
  let address;
  let counter;
  let active = -1;
  let frame = 0;
  let onscreen = false;
  let pinned = false;

  function makePreview() {
    preview = document.createElement('a');
    preview.className = 'project-preview';
    preview.target = '_blank';
    preview.rel = 'noopener';
    preview.innerHTML = '<div class="project-window"><div class="project-window-bar" aria-hidden="true"><span class="project-address"></span><span class="project-position"></span></div><div class="project-screen" aria-hidden="true"></div></div>';
    address = preview.querySelector('.project-address');
    counter = preview.querySelector('.project-position');
    const screen = preview.querySelector('.project-screen');
    slides = chapters.map(({ media, title }, index) => {
      if (!title.id) title.id = 'preview-project-' + (index + 1);
      const img = document.createElement('img');
      img.alt = '';
      img.src = media.querySelector('img').src;
      screen.append(img);
      return img;
    });
    gallery.prepend(preview);

    preview.addEventListener('pointermove', event => {
      if (!mouse.matches || event.pointerType === 'touch') return;
      const rect = preview.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      preview.style.setProperty('--tilt-x', (-6 * y).toFixed(2) + 'deg');
      preview.style.setProperty('--tilt-y', (9 * x).toFixed(2) + 'deg');
    });
    preview.addEventListener('pointerleave', () => {
      preview.style.removeProperty('--tilt-x');
      preview.style.removeProperty('--tilt-y');
    });
  }

  function paint() {
    frame = 0;
    if (!pinned) {
      for (const { media } of chapters) {
        const rect = media.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > innerHeight) continue;
        const drift = 2 * (innerHeight - rect.top) / (innerHeight + rect.height) - 1;
        media.style.setProperty('--project-drift', drift.toFixed(4));
      }
      return;
    }

    const stage = preview.getBoundingClientRect();
    // On phones the captions pass below the sticky image. On desktop they pass beside it.
    const middle = stacked.matches
      ? stage.bottom + (innerHeight - stage.bottom) * 0.4
      : stage.top + stage.height / 2;
    const centers = chapters.map(({ card }) => {
      const rect = card.getBoundingClientRect();
      return rect.top + rect.height / 2;
    });
    const next = centers.findIndex(center => center >= middle);
    let position = chapters.length - 1;
    if (next === 0) position = 0;
    if (next > 0) {
      position = next - 1 + (middle - centers[next - 1]) / (centers[next] - centers[next - 1]);
    }
    // Hold each image while its copy is centered, then uncover the next one from below.
    const current = Math.floor(position);
    const progress = Math.max(0, Math.min(1, (position - current - 0.25) / 0.5));
    const reveal = progress * progress * (3 - 2 * progress);
    slides.forEach((img, index) => {
      const incoming = index === current + 1 && reveal > 0;
      img.hidden = !(incoming || index === current);
      if (img.hidden) return;
      const distance = index - position;
      const zoom = 1 + Math.abs(distance) * 0.14;
      img.style.transform = `translateY(${(distance * 6).toFixed(2)}%) scale(${zoom.toFixed(3)})`;
      img.style.clipPath = incoming ? `inset(${((1 - reveal) * 100).toFixed(2)}% 0 0)` : '';
    });
    const index = Math.round(position);
    if (index !== active) {
      active = index;
      const { link, title } = chapters[index];
      preview.href = link.href;
      preview.setAttribute('aria-labelledby', title.id);
      address.textContent = new URL(link.href).hostname.replace(/^www\./, '');
      counter.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(chapters.length).padStart(2, '0');
    }
  }

  function schedule() {
    if (motion.matches && onscreen && !frame) frame = requestAnimationFrame(paint);
  }

  function configure() {
    cancelAnimationFrame(frame);
    frame = 0;
    pinned = motion.matches && enoughHeight.matches;
    if (pinned && !preview) makePreview();
    if (preview) preview.hidden = !pinned;
    gallery.classList.toggle('with-stage', pinned);
    gallery.classList.toggle('with-drift', motion.matches && !pinned);
    if (motion.matches) paint();
  }

  gallery.style.setProperty('--project-count', chapters.length);
  const header = document.querySelector('.unified-header');
  new ResizeObserver(() => {
    gallery.style.setProperty('--gallery-header-height', header.offsetHeight + 'px');
    schedule();
  }).observe(header);
  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    schedule();
  }).observe(gallery);
  new ResizeObserver(schedule).observe(gallery);
  // The legacy portfolio page scrolls its body, the homepage scrolls its document.
  document.addEventListener('scroll', schedule, { capture: true, passive: true });
  window.addEventListener('resize', schedule);
  enoughHeight.addEventListener('change', configure);
  motion.addEventListener('change', configure);
  configure();
})();
