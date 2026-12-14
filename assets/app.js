(() => {
  const input = document.querySelector("#crate-filter");
  const count = document.querySelector("#filter-count");
  const empty = document.querySelector("#empty");
  const clear = document.querySelector("#clear-filter");
  const status = document.querySelector("#copy-status");
  const rows = Array.from(document.querySelectorAll(".crate"));
  const sections = Array.from(document.querySelectorAll(".family"));
  const total = rows.length;

  if (!input || !count || !empty) return;

  function applyFilter() {
    const query = input.value.trim().toLowerCase();

    for (const row of rows) {
      const match = !query || row.dataset.search.includes(query);
      row.hidden = !match;
    }

    let visible = 0;
    for (const section of sections) {
      const shown = section.querySelectorAll(".crate:not([hidden])").length;
      section.hidden = shown === 0;
      visible += shown;
    }

    count.textContent = query
      ? `${visible} of ${total} crates`
      : `${total} crates`;
    empty.hidden = visible !== 0;
  }

  function clearFilter() {
    input.value = "";
    applyFilter();
    input.focus();
  }

  input.addEventListener("input", applyFilter);

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing =
      target instanceof HTMLElement &&
      (target.matches("input, textarea, select") || target.isContentEditable);

    if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      input.focus();
      input.select();
      return;
    }

    if (event.key === "Escape" && document.activeElement === input) {
      clearFilter();
    }
  });

  if (clear) {
    clear.addEventListener("click", clearFilter);
  }

  // Preserve a filtered view when the URL carries ?q=
  const params = new URLSearchParams(window.location.search);
  const initial = params.get("q");
  if (initial) {
    input.value = initial;
    applyFilter();
  }

  function fallbackCopy(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (_) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {
        // Fall through to the legacy path.
      }
    }
    return fallbackCopy(text);
  }

  document.addEventListener("click", async (event) => {
    const button = event.target instanceof Element ? event.target.closest(".copy") : null;
    if (!button) return;

    const crate = button.dataset.crate;
    if (!crate) return;

    const command = `cargo add ${crate}`;
    const ok = await copyText(command);

    if (!ok) {
      if (status) status.textContent = `Could not copy ${command}`;
      return;
    }

    button.dataset.copied = "true";
    if (status) status.textContent = `Copied ${command}`;

    if (button._copyTimer) clearTimeout(button._copyTimer);
    button._copyTimer = setTimeout(() => {
      delete button.dataset.copied;
      button._copyTimer = null;
    }, 1600);
  });
})();
