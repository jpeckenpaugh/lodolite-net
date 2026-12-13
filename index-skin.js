// Keep the shared INDEX button, SVG expressions, accessories and events intact.
(async () => {
  const root = document.querySelector('#idx-agent')?.shadowRoot;
  const button = root?.querySelector('.mascot');
  const body = button?.querySelector('.avatar-body-group');
  if (!body) return;

  // Show the real eyes immediately, even while the cube texture is loading.
  const entry = document.createElement('style');
  entry.textContent = `
    :host([data-sleeping]) .mascot > canvas,
    :host([data-sleeping]) .avatar-body-group,
    :host([data-sleeping]) .accessory { opacity: 0; }
    :host([data-chat-pending]) .bubble-shell { visibility: hidden; }
    @media (prefers-reduced-motion: no-preference) {
      .mascot > canvas { transition: opacity 300ms ease; }
      @starting-style { .mascot > canvas { opacity: 0; } }
    }
  `;
  root.append(entry);
  // The shared assistant may already have opened its first-visit greeting.
  const bubble = root.querySelector('.bubble');
  const isOpen = () => !bubble.hidden && bubble.classList.contains('is-visible');
  root.host.setAttribute('data-chat-pending', '');
  const awake = new Promise(resolve => {
    function wake() {
      root.host.removeAttribute('data-sleeping');
      resolve();
    }
    if (document.querySelector('#boot[data-ready]')) return wake();
    root.host.setAttribute('data-sleeping', '');
    button.addEventListener('pointerenter', wake, { once: true });
    button.addEventListener('focus', wake, { once: true });
    button.addEventListener('click', wake, { capture: true, once: true });
    document.addEventListener('studio-ready', wake, { once: true });
  });

  let automatic = false;
  button.addEventListener('click', event => {
    if (!root.host.hasAttribute('data-chat-pending')) return;
    root.host.removeAttribute('data-chat-pending');
    // Reveal a waiting greeting without toggling it closed.
    if (isOpen()) event.stopImmediatePropagation();
  }, { capture: true });

  async function scheduleChat(surface) {
    await awake;
    const fades = surface.getAnimations().filter(a => a.transitionProperty === 'opacity');
    await Promise.allSettled(fades.map(a => a.finished));
    setTimeout(() => {
      if (!root.host.hasAttribute('data-chat-pending')) return;
      root.host.removeAttribute('data-chat-pending');
      if (isOpen()) return;
      automatic = true;
      try { button.click(); } finally { automatic = false; }
    }, 700);
  }

  const sheet = new Image();
  sheet.src = 'index-cube.webp';
  try {
    await sheet.decode();
  } catch {
    return scheduleChat(body);
  }

  const size = 96;
  const columns = 8;
  const poses = 48;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return scheduleChat(body);

  function draw(pose) {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(sheet, pose % columns * size, Math.floor(pose / columns) * size,
                  size, size, 0, 0, size, size);
  }

  // Shared INDEX stores its navigation angle on the mascot, modulo 360.
  const angle = () => parseFloat(button.style.getPropertyValue('--avatar-angle')) || 0;
  let heading = angle();
  let position = (poses - heading * poses / 360) % poses;
  draw(position);
  const style = document.createElement('style');
  style.textContent = `
    .mascot { display: grid; place-items: center; }
    .mascot .avatar-body-group, .mascot.is-eyes-only canvas { display: none; }
    /* The cube is a separate canvas. Fade only the SVG overlay. */
    .mascot > svg { opacity: 0.9; }
    .mascot .eye circle { fill: url(#idx-avatar-ink); }
    .mascot :is(.eyes, .accessory) {
      filter: drop-shadow(0 0.6px 0.7px rgba(10, 25, 55, 0.24));
    }
    .mascot > canvas, .mascot > svg {
      grid-area: 1 / 1;
      width: 96px;
      height: 96px;
      scale: var(--cube-scale, 1);
      pointer-events: none;
    }
    .mascot > canvas { filter: drop-shadow(0 2px 4px #289eff38); }
    @media (prefers-reduced-motion: no-preference) {
      .mascot:not(.is-eyes-only) > :is(canvas, svg) {
        animation: studio-float 3.6s ease-in-out infinite;
      }
      @keyframes studio-float {
        0%, 100% { translate: 0 2px; }
        50% { translate: 0 -2px; }
      }
    }
  `;
  root.append(style);
  button.prepend(canvas);
  scheduleChat(canvas);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = t => t * t * (3 - 2 * t);
  let animation;
  let destination = position;
  const wrap = pose => ((pose % poses) + poses) % poses;

  function animateTo(end, spin = false) {
    cancelAnimationFrame(animation);
    const start = performance.now();
    const from = position;
    const duration = spin ? 1000 * 50 / 30 : 380;
    button.style.removeProperty('--cube-scale');

    function step(now) {
      const t = reduced.matches ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
      position = from + (end - from) * ease(t);
      draw(wrap(Math.round(position)));
      if (spin) {
        button.style.setProperty('--cube-scale', 0.5 + 0.5 * ease(Math.abs(2 * t - 1)));
      }
      if (t < 1) {
        animation = requestAnimationFrame(step);
      } else {
        animation = null;
        position = destination = wrap(end);
      }
    }
    step(start);
  }

  // Follow actual navigation, including keyboard actions and the 270° ↔ 0° seam.
  const navigation = new MutationObserver(() => {
    const next = angle();
    if (next === heading) return;
    const delta = (next - heading + 540) % 360 - 180;
    heading = next;
    destination -= delta * poses / 360;
    // If navigation interrupts a full spin, resume from its nearest revolution.
    destination += Math.round((position - destination) / poses) * poses;
    animateTo(destination);
  });
  navigation.observe(button, { attributes: true, attributeFilter: ['style'] });

  button.addEventListener('click', () => {
    if (!automatic && !animation && !reduced.matches) animateTo(position + poses, true);
  });
})();
