// The gallery's statistics: a treemap of kinds, the biggest days, and how full each set is.

// Lays out items, biggest first, as tiles as close to square as they'll go: [{ item, x, y, w, h }].
function treemapTiles(items, W, H) {
  const rest = [...items], out = [];
  let left = rest.reduce((sum, i) => sum + i.count, 0);
  let x = 0, y = 0, w = W, h = H;
  while (rest.length) {
    const side = Math.min(w, h), per = (w * h) / left;
    const row = [];
    let sum = 0, worst = Infinity;
    while (rest.length) {
      const thick = ((sum + rest[0].count) * per) / side;
      const now = Math.max(...[...row, rest[0]].map((i) => {
        const long = (i.count * per) / thick;
        return Math.max(long / thick, thick / long);
      }));
      if (now > worst) break;
      worst = now;
      sum += rest[0].count;
      row.push(rest.shift());
    }
    const thick = (sum * per) / side, across = w >= h;
    let along = 0;
    for (const item of row) {
      const long = (item.count * per) / thick;
      out.push(across ? { item, x, y: y + along, w: thick, h: long } : { item, x: x + along, y, w: long, h: thick });
      along += long;
    }
    if (across) { x += thick; w -= thick; } else { y += thick; h -= thick; }
    left -= sum;
  }
  return out;
}

function flagStats(root, { photoUrl, showDate }) {
  const STEPS = [1, 2, 5, 10, 30];   // the fewest flags that earn each shade
  const BIG_DAY = 3, GAP = 3, EDGE = 8;
  const SHORT = {   // for tiles too small for the whole name
    "Former dependent territory": "Former territory",
    "International organization": "Int’l org",
    "Civil society organization": "Civil society",
    "Gender and sexual identity": "Gender, sexual identity",
    "Burn camp or art project": "Burn camp or art",
    "Ethnic community": "Ethnic group",
    "Labor union": "Union",
    "Sports team": "Team",
    "Home planet": "Planet",
    Company: "Co.",
  };
  const count = (n) => `${n} ${n === 1 ? "flag" : "flags"}`;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function make(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  }
  function panel(title, note) {
    const p = make("section", "stats-panel");
    p.append(make("h2", "", title), make("p", "", note));
    root.append(p);
    return p;
  }

  const kinds = panel("Kinds of flags", "Bigger tiles have more flags. Point at or tap one to see them.");
  const treemap = make("div", "treemap");
  kinds.append(treemap);
  const days = panel("Biggest days", `Days with ${BIG_DAY} or more flags, and where I was`);
  const sets = panel("Full sets", "How much of each set I’ve found");
  const dayRows = make("div"), setRows = make("div");
  days.append(dayRows);
  sets.append(setRows);

  // ---------- The list that opens over a tile or bar ----------
  const tip = make("div", "stats-tip");
  tip.id = "stats-tip";
  tip.hidden = true;
  document.body.append(tip);
  let from = null;

  function close() {
    from?.classList.remove("on");
    from?.removeAttribute("aria-describedby");
    from = null;
    tip.hidden = true;
  }
  function open(el, { title, entries, missing }, x, y) {
    if (from !== el) {
      close();
      from = el;
      el.classList.add("on");
      el.setAttribute("aria-describedby", tip.id);
      const list = make("ul");
      for (const e of [...entries].sort((a, b) => a.name.localeCompare(b.name))) {
        const item = make("li", "", e.name), img = make("img");
        img.alt = "";
        img.src = e.official || photoUrl(e.photo.id, `icon${e.icon}`);
        item.prepend(img);
        list.append(item);
      }
      list.style.columnCount = Math.min(innerWidth < 560 ? 2 : 3, Math.ceil(entries.length / 9)) || 1;
      tip.replaceChildren(make("b", "", title), list);
      if (missing?.length) {
        tip.append(make("p", "", missing.length > 60 ? `${missing.length} still to find` : `Still to find: ${missing.join(", ")}`));
      }
      tip.hidden = false;
    }
    const { offsetWidth: w, offsetHeight: h } = tip;
    const beside = x + 16 + w > innerWidth - EDGE ? x - 16 - w : x + 16;
    tip.style.left = `${clamp(beside, EDGE, Math.max(EDGE, innerWidth - w - EDGE))}px`;
    tip.style.top = `${clamp(y + 16, EDGE, Math.max(EDGE, innerHeight - h - EDGE))}px`;
  }
  function opens(el, what) {
    const here = () => {
      const r = el.getBoundingClientRect();
      open(el, what, r.left + Math.min(r.width / 2, 200), r.bottom - 12);
    };
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.addEventListener("pointermove", (e) => e.pointerType === "mouse" && open(el, what, e.clientX, e.clientY));
    el.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && close());
    el.addEventListener("focus", () => el.matches(":focus-visible") && here());
    el.addEventListener("blur", close);
    el.addEventListener("click", () => from !== el && here());
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      if (from === el) close(); else here();
    });
    return el;
  }
  document.addEventListener("pointerdown", (e) => from && !from.contains(e.target) && close());
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
  // Tabbing to a tile can scroll the page, and that shouldn't close its list.
  addEventListener("scroll", () => from && (from.matches(":focus-visible") ? from.dispatchEvent(new Event("focus")) : close()), { passive: true });

  // ---------- Kinds ----------
  let groups = [], width = 0;
  function drawTreemap() {
    const W = treemap.clientWidth;
    if (!W || !groups.length) return;
    width = W;
    close();
    const H = W < 560 ? 760 : clamp(W * 0.5, 480, 620);
    treemap.style.height = `${H}px`;
    treemap.replaceChildren(...treemapTiles(groups, W + GAP, H + GAP).map(({ item, x, y, w, h }) => {
      const t = opens(make("div", `heat-${STEPS.findLastIndex((least) => item.count >= least) + 1}`),
        { title: `${item.kind}: ${count(item.count)}`, entries: item.entries });
      t.setAttribute("aria-label", `${item.kind}, ${count(item.count)}`);
      Object.assign(t.style, { left: `${x}px`, top: `${y}px`, width: `${w - GAP}px`, height: `${h - GAP}px` });
      t.append(make("b", "", item.kind), make("span", "", String(item.count)));
      return t;
    }));
    for (const t of treemap.children) {
      const name = t.firstChild, over = () => name.scrollWidth > name.clientWidth || t.scrollHeight > t.clientHeight;
      if (over()) t.classList.add("small");
      if (over() && SHORT[name.textContent]) name.textContent = SHORT[name.textContent];
      if (over()) name.remove();
    }
  }
  new ResizeObserver(() => treemap.clientWidth !== width && drawTreemap()).observe(treemap);
  document.fonts?.ready.then(drawTreemap);

  const groupBy = (entries, of) => {
    const found = new Map();
    for (const e of entries) found.set(of(e), [...(found.get(of(e)) || []), e]);
    return [...found];
  };

  // ---------- Bars ----------
  function row(title, note, bar, what) {
    const r = opens(make("div", "stat-row"), what);
    const label = make("span", "", title);
    label.append(make("small", "", note));
    r.append(label, bar);
    return r;
  }
  function showDays(entries) {
    const big = groupBy(entries, (e) => e.photo.date)
      .filter(([, list]) => list.length >= BIG_DAY)
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    dayRows.replaceChildren(...big.map(([date, list]) => {
      const where = groupBy(list, (e) => e.photo.place).sort((a, b) => b[1].length - a[1].length)
        .map(([place]) => place).filter(Boolean).join(" and ");
      const bar = make("span", "stat-bar"), fill = make("i");
      fill.style.width = `calc((100% - 32px) * ${list.length / big[0][1].length})`;
      bar.append(fill, make("b", "", String(list.length)));
      return row(showDate(date), where, bar, { title: `${showDate(date)}: ${count(list.length)}`, entries: list });
    }));
  }
  function showSets(entries, list) {
    const byKey = new Map(entries.map((e) => [e.key, e]));
    const share = (s) => s.found.length / s.total;
    setRows.replaceChildren(...[...list].sort((a, b) => share(b) - share(a) || a.total - b.total).map((s) => {
      const bar = make("span", "stat-bar track"), fill = make("i");
      fill.style.width = `${share(s) * 100}%`;
      bar.append(fill);
      const note = `${s.found.length} of ${s.total}`;
      return row(s.name, `${note} · ${Math.round(share(s) * 100)}%`, bar,
        { title: `${s.name}: ${note}`, entries: s.found.map((k) => byKey.get(k)), missing: s.missing });
    }));
  }

  function show({ entries, sets: list }) {
    groups = groupBy(entries, (e) => e.kind)
      .map(([kind, found]) => ({ kind, count: found.length, entries: found }))
      .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
    drawTreemap();
    showDays(entries);
    showSets(entries, list);
  }
  return { show };
}
