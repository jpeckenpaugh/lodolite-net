// Use the 3D cube avatar from Lodolite Studio on the crate index.
// The shared INDEX component supplies the eyes, accessory, and navigation angle;
// this skin swaps its procedural body for the 48-pose cube sprite sheet.
(async () => {
  const AGENT_ID = "idx-agent";
  const waitForAgent = () =>
    new Promise((resolve) => {
      const find = () => document.getElementById(AGENT_ID)?.shadowRoot;
      const existing = find();
      if (existing) {
        resolve(existing);
        return;
      }
      const observer = new MutationObserver(() => {
        const root = find();
        if (root) {
          observer.disconnect();
          resolve(root);
        }
      });
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
      window.setTimeout(() => {
        observer.disconnect();
        resolve(find() || null);
      }, 5000);
    });

  const root = window.idxReady
    ? (await window.idxReady).shadowRoot
    : await waitForAgent();
  if (!root) {
    return;
  }

  const button = root.querySelector(".mascot");
  const body = button?.querySelector(".avatar-body-group");
  if (!button || !body) {
    return;
  }

  // Register before decoding. Keep the SVG available if the sheet fails.
  root.host.idxSkinReady = installCube(root, button);

  async function installCube(root, button) {
    const SHEET_URL = "assets/index-cube.webp";
    const SIZE = 96;
    const COLUMNS = 8;
    const POSES = 48;

    const style = document.createElement("style");
    style.textContent = `
      .mascot { display: grid; grid-template: 100% / 100%; place-items: center; }
      .mascot .avatar-body-group { display: none; }
      .mascot .eye circle { fill: url(#idx-avatar-ink); }
      .mascot :is(.eyes, .accessory) {
        filter: drop-shadow(0 0.6px 0.7px rgba(10, 25, 55, 0.24));
      }
      .mascot > canvas,
      .mascot > svg {
        grid-area: 1 / 1;
        width: 100%;
        height: 100%;
        scale: var(--cube-scale, 1);
        pointer-events: none;
      }
      .mascot > canvas { filter: drop-shadow(0 2px 4px #289eff38); }
      @media (prefers-reduced-motion: no-preference) {
        .mascot:not(.is-entering) > :is(canvas, svg) {
          animation: lodolite-float 3.6s ease-in-out infinite;
        }
        @keyframes lodolite-float {
          0%, 100% { translate: 0 2px; }
          50% { translate: 0 -2px; }
        }
      }
    `;

    const sheet = new Image();
    sheet.src = new URL(SHEET_URL, document.baseURI).href;
    try {
      await sheet.decode();
    } catch (error) {
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    canvas.setAttribute("aria-hidden", "true");
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    const draw = (pose) => {
      context.clearRect(0, 0, SIZE, SIZE);
      context.drawImage(
        sheet,
        (pose % COLUMNS) * SIZE,
        Math.floor(pose / COLUMNS) * SIZE,
        SIZE,
        SIZE,
        0,
        0,
        SIZE,
        SIZE,
      );
    };

    // The shared component stores its navigation angle on the mascot.
    const angle = () =>
      parseFloat(button.style.getPropertyValue("--avatar-angle")) || 0;
    let heading = angle();
    let position = (POSES - (heading * POSES) / 360) % POSES;
    draw(position);
    root.append(style);
    button.prepend(canvas);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const ease = (t) => t * t * (3 - 2 * t);
    let animation = 0;
    let destination = position;
    const wrap = (pose) => ((pose % POSES) + POSES) % POSES;

    const animateTo = (end, spin = false) => {
      cancelAnimationFrame(animation);
      const start = performance.now();
      const from = position;
      const duration = spin ? (1000 * 50) / 30 : 380;
      button.style.removeProperty("--cube-scale");

      const step = (now) => {
        const t = reduced.matches
          ? 1
          : Math.max(0, Math.min(1, (now - start) / duration));
        position = from + (end - from) * ease(t);
        draw(wrap(Math.round(position)));
        if (spin) {
          button.style.setProperty(
            "--cube-scale",
            0.5 + 0.5 * ease(Math.abs(2 * t - 1)),
          );
        }
        if (t < 1) {
          animation = requestAnimationFrame(step);
        } else {
          animation = 0;
          position = destination = wrap(end);
        }
      };
      step(start);
    };

    const navigation = new MutationObserver(() => {
      const next = angle();
      if (next === heading) {
        return;
      }
      const delta = ((next - heading + 540) % 360) - 180;
      heading = next;
      destination -= (delta * POSES) / 360;
      destination += Math.round((position - destination) / POSES) * POSES;
      animateTo(destination);
    });
    navigation.observe(button, {
      attributes: true,
      attributeFilter: ["style"],
    });

    button.addEventListener("click", () => {
      if (!animation && !reduced.matches) {
        animateTo(position + POSES, true);
      }
    });
  }
})();
