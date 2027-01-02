(function () {
  const $ = (id) => document.getElementById(id);
  const photoUrl = (id, size = "small") => `/photos/${encodeURIComponent(id)}-${size}.jpg`;
  const normalize = (s) => s.normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().trim();
  const singular = (q) => q.replace(/ies$/, "y").replace(/([^s])s$/, "$1");
  const matches = (e, q) => [e.name, e.photo.place, e.kind].some((t) => normalize(t).includes(q)) ||
    normalize(e.kind).includes(singular(q));   // "countries" finds the kind "Country"
  const showDate = (iso, opts = { year: "numeric", month: "short", day: "numeric" }) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", ...opts });

  function make(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  }

  let quest = { entries: [] };

  // ---------- Hold to zoom, as in VEXIL ----------
  const zoom = $("zoom"), zoomImg = zoom.querySelector("img");
  function showZoom(src, w, h) {
    const s = Math.min(innerWidth * 0.9 / w, innerHeight * 0.85 / h);
    zoomImg.style.width = `${w * s}px`;
    zoomImg.style.height = `${h * s}px`;
    zoomImg.src = src;
    zoom.classList.add("show");
  }
  const hideZoom = () => zoom.classList.remove("show");
  let justClosed = false;
  document.addEventListener("pointerdown", () => { justClosed = zoom.classList.contains("show"); hideZoom(); }, true);
  document.addEventListener("keydown", (e) => e.key === "Escape" && hideZoom());

  function holdToZoom(img, fullSrc) {
    let timer, held = false;
    img.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      held = false;
      timer = setTimeout(() => {
        held = true;
        showZoom(fullSrc(), img.naturalWidth || img.width, img.naturalHeight || img.height);
      }, 200);
    });
    ["pointerup", "pointercancel", "pointerleave"].forEach((t) => img.addEventListener(t, () => {
      clearTimeout(timer);
      zoom.classList.remove("show");
    }));
    img.addEventListener("click", (e) => {
      if (held) e.stopImmediatePropagation();
      held = false;
    }, true);
    img.addEventListener("dragstart", (e) => e.preventDefault());
    img.addEventListener("contextmenu", (e) => held && e.preventDefault());
  }

  // ---------- Gallery ----------
  let hoveredCycle = null;

  function renderCard(entry) {
    const p = entry.photo;
    const slides = [{
      src: photoUrl(p.id), full: photoUrl(p.id, "large"), alt: `Daniel with the ${entry.name} flag`, kind: entry.kind,
    }];
    if (entry.official) {
      slides.push({
        src: entry.official, full: entry.official, alt: `Flag of ${entry.name}`,
        kind: entry.kind, official: true,
      });
    }

    const card = make("div", "card quest-card");
    card.style.setProperty("--shape", p.shape);
    card.style.setProperty("--focus", p.focus);
    const wrap = make("div", "img-wrap");
    const img = make("img");
    img.loading = "lazy";
    const name = make("div", "name", entry.name);
    const kind = make("div", "stats kind");
    const note = make("div", "stats", [p.place, showDate(p.date)].filter(Boolean).join(" · "));
    note.title = note.textContent;
    let i = 0;
    const show = (n) => {
      i = n % slides.length;
      const s = slides[i];
      img.src = s.src;
      img.alt = s.alt;
      img.classList.toggle("official", !!s.official);
      kind.textContent = kind.title = s.kind;
    };
    holdToZoom(img, () => slides[i].full);
    if (slides.length > 1) {
      const next = () => show(i + 1);
      img.classList.add("cycles");
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.addEventListener("click", next);
      img.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        next();
      });
      card.addEventListener("mouseenter", () => { hoveredCycle = next; });
      card.addEventListener("mouseleave", () => { hoveredCycle = null; });
    }
    show(0);
    wrap.appendChild(img);
    card.append(wrap, name, kind, note);
    return card;
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowRight" || !hoveredCycle || e.target.matches("input, select")) return;
    e.preventDefault();
    hoveredCycle();
  });

  const SORTS = {
    new: (a, b) => b.photo.date.localeCompare(a.photo.date) || a.name.localeCompare(b.name),
    old: (a, b) => a.photo.date.localeCompare(b.photo.date) || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name),
  };

  let layout = "timeline";
  let only = null;   // flags picked on the statistics page: { label, keys }
  const chart = flagChart($("chart"), { photoUrl, showDate, zoom: (...photo) => justClosed || showZoom(...photo) });
  const flagList = flagListPopup({ photoUrl });
  const map = flagMap($("map"), { flagList, onChange: () => renderGallery() });
  const stats = flagStats($("stats"), { flagList, showDate, openCards });
  let mapLoad = null;
  // The outlines are large, so they wait until someone opens the map or the statistics.
  function loadMap() {
    const get = (url) => fetch(url).then((res) => (res.ok ? res.json() : Promise.reject(new Error(`status ${res.status}`))));
    mapLoad ||= Promise.all([get("/map.json"), get("/places.json")]).then(
      ([outlines, where]) => { map.load(outlines, where); stats.loadMap(outlines); mapLoad.done = true; },
      () => { mapLoad = null; mapFailed = true; },
    ).then(() => layout === "map" && renderGallery());
  }
  let mapFailed = false;
  function setLayout(to) {
    layout = to;
    document.querySelectorAll("[data-layout]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.layout === to)));
    if (["map", "stats"].includes(layout)) { mapFailed = false; loadMap(); }
    renderGallery();
  }
  document.querySelectorAll("[data-layout]").forEach((b) => b.addEventListener("click", () => setLayout(b.dataset.layout)));

  // From a statistic to its photos. The button by the search box goes back to every flag.
  function openCards({ label, entries }) {
    only = { label, keys: new Set(entries.map((e) => e.key)) };
    $("gallery-search").value = "";
    setLayout("cards");
    scrollTo(0, 0);
    $("gallery-only").focus({ preventScroll: true });
  }
  $("gallery-only").addEventListener("click", () => {
    only = null;
    renderGallery();
    $("gallery-search").focus({ preventScroll: true });
  });

  function renderGallery() {
    const q = layout === "stats" ? "" : normalize($("gallery-search").value);   // statistics cover every flag
    const picked = layout === "stats" ? null : only;
    const list = quest.entries
      .filter((e) => matches(e, q) && (!picked || picked.keys.has(e.key)))
      .sort(SORTS[$("gallery-sort").value]);
    hoveredCycle = null;
    $("chart").classList.toggle("hidden", layout !== "timeline" || !quest.entries.length);
    $("map").classList.toggle("hidden", layout !== "map" || !mapLoad?.done);
    $("stats").classList.toggle("hidden", layout !== "stats" || !quest.entries.length);
    $("gallery-search").classList.toggle("hidden", layout === "stats");
    $("gallery-only").classList.toggle("hidden", !picked);
    $("gallery-only").textContent = picked ? `${picked.label} ✕` : "";
    $("gallery-only").setAttribute("aria-label", picked ? `Showing ${picked.label}. Show every flag` : "");
    if (layout === "timeline") chart.show(list);
    if (layout === "stats") stats.show(quest);
    if (layout === "map") map.show(list);
    const cards = layout === "cards" ? list : layout === "map" ? map.picked(list) : [];
    $("gallery").classList.toggle("hidden", ["timeline", "stats"].includes(layout) && list.length > 0);
    $("gallery-sort").classList.toggle("hidden", ["timeline", "stats"].includes(layout) || (layout === "map" && !map.open));
    $("gallery").replaceChildren(...cards.map(renderCard));
    if (layout === "map" && !mapLoad?.done) {
      $("gallery").append(make("p", "empty-note", mapFailed ? "The map didn't load. Press Map to try again." : "Loading the map…"));
      return;
    }
    const total = quest.entries.length;
    $("gallery-count").textContent = q || picked ? `${list.length} of ${total} flags` : `${total} ${total === 1 ? "flag" : "flags"} found`;
    if (!list.length) $("gallery").append(make("p", "empty-note", q || picked ? "No matches." : "No flags yet."));
  }
  $("gallery-search").addEventListener("input", renderGallery);
  $("gallery-sort").addEventListener("change", renderGallery);

  fetch("/quest.json")
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`status ${res.status}`))))
    .then((data) => {
      quest = data;
      chart.load(quest.entries);
      renderGallery();
    })
    .catch(() => {
      $("gallery").replaceChildren(make("p", "empty-note", "The flags didn't load. Try reloading the page."));
    });
})();
