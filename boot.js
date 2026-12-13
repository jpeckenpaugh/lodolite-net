(async () => {
  const boot = document.querySelector('#boot');
  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  const asset = preview || params.has('reduced') ? 'boot-small' : 'boot';
  const fps = 30;
  const stride = 2 * fps;
  const cycle = stride * 4;
  const duration = cycle * 1000 / fps;
  // Proportional advances from ldlt-fiveseven 0.1.0, smooth 5x.
  const wordmark = document.querySelector('#wordmark');
  let offset = 0;
  const letters = [28, 28, 28, 28, 18, 18, 28, 27].map(width => {
    const letter = document.createElement('span');
    letter.style.width = width + 'px';
    letter.style.backgroundPositionX = -offset + 'px';
    offset += width;
    wordmark.append(letter);
    return letter;
  });
  const poster = new Image(128, 128);
  poster.alt = '';
  poster.src = asset + '-gem.png';
  boot.append(poster);

  let spinStarted = false;
  let spinTimelinePromise = null;

  function loadSpinTimeline() {
    if (spinTimelinePromise) return spinTimelinePromise;
    spinTimelinePromise = (async () => {
      const response = await fetch(asset + '.webp?v=128');
      if (!response.ok) throw new Error('boot.webp ' + response.status);
      const data = await response.arrayBuffer();
      const decoder = new ImageDecoder({ data, type: 'image/webp' });
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      const frameCount = track && track.frameCount ? track.frameCount : 240;
      return { decoder, frameCount };
    })();
    return spinTimelinePromise;
  }

  async function enableSpin() {
    if (
      spinStarted ||
      preview ||
      asset !== 'boot' ||
      typeof ImageDecoder !== 'function'
    ) {
      return;
    }
    spinStarted = true;
    const labels = ['Gem', 'Human', 'Chip', 'Buddha'];
    const canvas = document.createElement('canvas');
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const backingSize = Math.round(128 * pixelRatio);
    canvas.width = canvas.height = backingSize;
    canvas.style.width = '128px';
    canvas.style.height = '128px';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let timeline;
    try {
      timeline = await loadSpinTimeline();
    } catch (error) {
      console.warn('Skipping interactive spin', error);
      return;
    }
    const { decoder, frameCount } = timeline;
    const stride = Math.round(frameCount / labels.length);
    const cache = new Map();
    const cacheLimit = 48;

    const frameAt = async (frameIndex) => {
      const index = ((Math.round(frameIndex) % frameCount) + frameCount) % frameCount;
      const cached = cache.get(index);
      if (cached) return cached;
      const { image } = await decoder.decode({ frameIndex: index });
      const bitmap = await createImageBitmap(image);
      image.close();
      cache.set(index, bitmap);
      while (cache.size > cacheLimit) {
        const oldest = cache.keys().next().value;
        const stale = cache.get(oldest);
        cache.delete(oldest);
        if (stale && stale.close) stale.close();
      }
      return bitmap;
    };

    const paint = async (atTick) => {
      const bitmap = await frameAt(atTick);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    };

    let tick = 0;
    let target = 0;
    let lastTime;
    let current = 0;
    let playing = false;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const play = async (now) => {
      if (!canvas.isConnected) {
        playing = false;
        return;
      }
      if (lastTime !== undefined) {
        tick = Math.min(target, tick + (now - lastTime) * fps / 1000);
      }
      lastTime = now;
      try {
        await paint(tick);
      } catch (error) {
        playing = false;
        return;
      }
      if (tick < target) {
        requestAnimationFrame(play);
        return;
      }
      playing = false;
    };

    const advance = () => {
      current = (current + 1) % labels.length;
      target += stride;
      boot.setAttribute('aria-label', 'Lodolite ' + labels[current]);
      if (!reduce) {
        boot.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(.9)' }, { transform: 'scale(1)' }],
          { duration: 180, easing: 'ease-out' }
        );
      }
      if (reduce) {
        tick = target;
        playing = false;
        paint(tick).catch(() => {});
        return;
      }
      if (!playing) {
        playing = true;
        lastTime = undefined;
        requestAnimationFrame(play);
      }
    };

    try {
      await paint(0);
    } catch (error) {
      console.warn('Skipping interactive spin', error);
      return;
    }
    boot.replaceChildren(canvas);
    boot.classList.add('spin-ready');
    boot.style.cursor = 'pointer';
    boot.setAttribute('role', 'button');
    boot.setAttribute('tabindex', '0');
    boot.setAttribute('aria-label', 'Lodolite Gem. Activate to spin to Human.');
    boot.addEventListener('click', advance);
    boot.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        advance();
      }
    });
  }

  function finish(interactive = false) {
    if (!boot.classList.contains('resting')) {
      boot.replaceChildren(poster);
      boot.classList.add('resting');
      boot.setAttribute('aria-label', 'Lodolite gem');
      signalReady();
    }
    if (interactive) enableSpin();
  }

  function signalReady() {
    if (boot.hasAttribute('data-ready')) return;
    boot.setAttribute('data-ready', '');
    document.dispatchEvent(new Event('studio-ready'));
  }

  function revealLetters() {
    const revealDuration = duration / 2;
    const interval = revealDuration / letters.length;
    setTimeout(signalReady, 2000);
    letters.forEach((letter, i) => {
      letter.animate([{opacity: 0}, {opacity: 1}], {
        duration: interval, delay: i * interval, easing: 'ease-in-out', fill: 'both'
      });
    });
  }

  if (!preview) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish(true);
    boot.addEventListener('click', () => finish(), { once: true });
    const movie = new Image(128, 128);
    movie.alt = '';
    movie.src = asset + '.webp?v=128';
    try {
      await movie.decode();
    } catch {
      return finish(true);
    }
    if (boot.classList.contains('resting')) return;
    boot.replaceChildren(movie);
    revealLetters();
    if (asset === 'boot' && typeof ImageDecoder === 'function') {
      loadSpinTimeline().catch(() => {});
    }
    setTimeout(() => finish(true), duration);
    return;
  }

  // Only the interactive reduced-model preview needs random access to poses.
  const models = ['gem', 'human', 'npu', 'buddha'];
  const frontPose = [4, 4, 49, 4];
  const boxes = [[57,29,206,266], [30,22,260,286], [11,44,298,233], [29,24,262,271]];
  const poses = 50;
  const count = 100;
  const overlap = count - stride;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return finish();
  try {
    const frames = await Promise.all(models.map(model =>
      Promise.all(Array.from({length: poses}, async (_, i) => {
        const image = new Image();
        image.src = 'frames/' + model + '/' + String(i).padStart(2, '0') + '.png';
        await image.decode();
        return image;
      }))
    ));
    boot.replaceChildren(canvas);
    revealLetters();
    // Add weighted premultiplied pixels so overlapping opaque regions stay opaque.
    ctx.globalCompositeOperation = 'lighter';
    let tick = 0;
    let lastTime;
    let target = Infinity;
    let pending;
    const labels = ['Gem', 'Human', 'Chip', 'Buddha'];
    const controls = document.createElement('div');

    function cycleTo(name) {
      const index = labels.indexOf(name);
      if (index < 0) throw new RangeError('Unknown model: ' + name);
      // Choose the next matching apex, including the current one when held.
      const apex = index * stride;
      target = apex + Math.ceil((tick - apex) / cycle) * cycle;
      resume(name);
    }

    function resume(selection) {
      for (const button of controls.children) {
        button.setAttribute('aria-pressed', String(button.textContent === selection));
      }
      if (pending == null) {
        lastTime = undefined;
        pending = requestAnimationFrame(play);
      }
    }

    controls.id = 'controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Cycle to a model or resume looping');
    for (const name of [...labels, 'Loop']) {
      const button = document.createElement('button');
      button.textContent = name;
      button.onclick = () => {
        if (name !== 'Loop') return cycleTo(name);
        target = Infinity;
        resume('Loop');
      };
      controls.append(button);
    }
    wordmark.after(controls);

    function play(now) {
      pending = null;
      if (!canvas.isConnected || canvas.classList.contains('resting')) return;
      if (lastTime !== undefined) tick = Math.min(target, tick + (now - lastTime) * fps / 1000);
      lastTime = now;
      const t = (tick + count / 2) % cycle;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      frames.forEach((sequence, model) => {
        // The previous Buddha spin overlaps the next gem.
        const offset = t - model * stride;
        const age = offset < 0 ? offset + cycle : offset;
        if (age < 0 || age >= count) return;
        const fadeIn = age / overlap;
        const fadeOut = (count - age) / overlap;
        ctx.globalAlpha = Math.min(1, fadeIn, fadeOut);

        const u = Math.abs(2 * age / count - 1);
        const turn = 0.08 * u + 0.92 * u ** 3 * (10 - 15 * u + 6 * u * u);
        const delta = Math.round(poses * turn / 2);
        const frame = (frontPose[model] + (age < count / 2 ? -delta : delta) + poses) % poses;
        const rise = 1 - u;
        const scale = 0.5 + 0.5 * rise * rise * (3 - 2 * rise);
        const [x, y, w, h] = boxes[model];
        const ratio = canvas.width * scale / Math.max(w, h);
        ctx.drawImage(sequence[frame], x, y, w, h,
          (canvas.width - w * ratio) / 2, (canvas.height - h * ratio) / 2, w * ratio, h * ratio);
      });
      if (tick < target) pending = requestAnimationFrame(play);
    }
    resume('Loop');
  } catch (error) {
    console.warn('Skipping Studio animation', error);
    finish();
  }
})();
