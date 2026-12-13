(async () => {
  const canvas = document.querySelector('#boot');
  const preview = new URLSearchParams(location.search).has('preview');
  const models = ['gem', 'human', 'npu', 'buddha'];
  const frontPose = { gem: 1, human: 3, npu: 49, buddha: 3 };
  const count = 50;
  const overlap = 20;
  const stride = count - overlap;
  const cycle = models.length * stride;
  const fps = 30;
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
  const ctx = canvas.getContext('2d');
  const stop = () => {
    if (canvas.classList.contains('resting')) return;
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    canvas.classList.add('resting');
    for (const letter of letters) letter.style.opacity = '1';
    canvas.setAttribute('aria-label', 'Lodolite gem');
    document.dispatchEvent(new Event('studio-ready'));
  };
  if (!preview) canvas.addEventListener('click', stop);
  if (!ctx || (!preview && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    return stop();
  }

  const timeout = setTimeout(stop, 8000);
  try {
    const frames = await Promise.all(models.map(model =>
      Promise.all(Array.from({length: count}, async (_, i) => {
        const image = new Image();
        image.src = 'frames/' + model + '/' + String(i).padStart(2, '0') + '.png';
        await image.decode();
        return image;
      }))
    ));
    clearTimeout(timeout);
    if (canvas.classList.contains("resting")) return;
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

    if (preview) {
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
    }

    function play(now) {
      pending = null;
      if (!canvas.isConnected || canvas.classList.contains('resting')) return;
      if (lastTime !== undefined) tick = Math.min(target, tick + (now - lastTime) * fps / 1000);
      lastTime = now;
      if (!preview && tick >= cycle) return stop();
      // Reveal once, on the same clock as the first rotation sequence.
      const progress = tick * letters.length / cycle;
      letters.forEach((letter, i) => {
        if (letter.style.opacity === '1') return;
        const u = Math.min(1, Math.max(0, progress - i));
        letter.style.opacity = String(u * u * (3 - 2 * u));
      });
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

        // Variable frame holds preserve all 50 poses at 30 fps on average.
        const phase = age / count;
        const eased = phase * phase * (3 - 2 * phase);
        // Align each model’s chosen pose with peak scale.
        const frame = (Math.floor(eased * count) + count / 2 + frontPose[models[model]]) % count;
        const rise = 1 - Math.abs(2 * phase - 1);
        const scale = 0.5 + 0.5 * rise * rise * (3 - 2 * rise);
        const size = canvas.width * scale;
        const inset = (canvas.width - size) / 2;
        ctx.drawImage(sequence[frame], inset, inset, size, size);
      });
      if (tick < target) pending = requestAnimationFrame(play);
    }
    resume('Loop');
    if (preview) setTimeout(() => document.dispatchEvent(new Event('studio-ready')), cycle * 1000 / fps);
  } catch (error) {
    clearTimeout(timeout);
    console.warn('Skipping Studio animation', error);
    stop();
  }
})();
