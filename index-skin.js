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
    :host([data-sleeping]) .bubble-shell { visibility: hidden; }
    @media (prefers-reduced-motion: no-preference) {
      .mascot > canvas { transition: opacity 600ms ease; }
      @starting-style { .mascot > canvas { opacity: 0; } }
    }
  `;
  root.append(entry);
  const wake = () => root.host.removeAttribute('data-sleeping');
  if (!document.querySelector('#boot.resting')) {
    root.host.setAttribute('data-sleeping', '');
    button.addEventListener('pointerenter', wake, { once: true });
    button.addEventListener('click', wake, { once: true });
    button.addEventListener('focus', wake, { once: true });
    document.addEventListener('studio-ready', wake, { once: true });
  }

  const sheet = new Image();
  sheet.src = 'index-cube.webp';
  try {
    await sheet.decode();
  } catch {
    return; // Keep the original SVG body if the texture fails.
  }

  const size = 96;
  const columns = 8;
  const poses = 48;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  function draw(pose) {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(sheet, pose % columns * size, Math.floor(pose / columns) * size,
                  size, size, 0, 0, size, size);
  }

  draw(0);
  const style = document.createElement('style');
  style.textContent = `
    .mascot { display: grid; place-items: center; }
    .mascot .avatar-body-group, .mascot.is-eyes-only canvas { display: none; }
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

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = t => t * t * (3 - 2 * t);
  let turning = false;
  function turn() {
    if (turning || reduced.matches) return;
    turning = true;
    const start = performance.now();
    const duration = 1000 * 50 / 30;
    let previous = 0;
    function step(now) {
      const t = reduced.matches ? 1 : Math.max(0, Math.min(1, (now - start) / duration));
      const pose = Math.round(poses * ease(t)) % poses;
      if (pose !== previous) draw(pose);
      previous = pose;
      const scale = 0.5 + 0.5 * ease(Math.abs(2 * t - 1));
      button.style.setProperty('--cube-scale', scale);
      if (t < 1) requestAnimationFrame(step);
      else turning = false;
    }
    requestAnimationFrame(step);
  }
  button.addEventListener('click', turn);
})();
