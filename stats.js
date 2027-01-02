// The gallery's statistics: headline numbers, a treemap of kinds, a map of countries, kinds by month, a running total, the biggest days,
// and how full each set is. Anything with flags lists them on hover or tap, and a click opens their photos.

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

const DAY = 864e5;
const dayNumber = (iso) => Date.parse(`${iso}T00:00:00Z`) / DAY;

// Stretches in one place with at least `least` flags and no more than `gap` days between finds.
function flagTrips(entries, least = 8, gap = 3) {
  const trips = [], open = new Map();
  for (const e of [...entries].sort((a, b) => a.photo.date.localeCompare(b.photo.date))) {
    const { place, date } = e.photo;
    let trip = open.get(place);
    if (!trip || dayNumber(date) - dayNumber(trip.to) > gap) {
      trip = { place, from: date, to: date, entries: [] };
      open.set(place, trip);
      trips.push(trip);
    }
    trip.to = date;
    trip.entries.push(e);
  }
  return trips.filter((t) => t.place && t.entries.length >= least);
}

// The longest wait between two days with a find: { days, from, to }.
function longestWait(dates) {
  const days = [...new Set(dates)].sort();
  return days.slice(1).map((to, i) => ({ days: dayNumber(to) - dayNumber(days[i]), from: days[i], to }))
    .reduce((a, b) => (b.days > a.days ? b : a), { days: 0 });
}

// Every month from the first to the last, as "2026-01".
function monthsBetween(first, last) {
  const out = [];
  let [y, m] = first.split("-").map(Number);
  for (let month = first.slice(0, 7); month <= last.slice(0, 7); month = `${y}-${String(m).padStart(2, "0")}`) {
    out.push(month);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

function flagStats(root, { photoUrl, showDate, openCards }) {
  const STEPS = [1, 2, 5, 10, 30];   // the fewest flags that earn each shade
  const MONTH_STEPS = [1, 2, 3, 5, 8];   // the same, for one month
  const BIG_DAY = 3, GAP = 3, EDGE = 8;
  const SHORT = {   // for tiles too small for the whole name
    "International organization": "Int’l org",
    "Civil society organization": "Civil society",
    "Gender and sexual identity": "Gender, sexual identity",
    "Ethnic community": "Ethnic group",
    "Labor union": "Union",
    "Sports team": "Team",
    "Home planet": "Planet",
    Company: "Co.",
  };
  const count = (n) => `${n} ${n === 1 ? "flag" : "flags"}`;
  const heat = (steps, n) => `heat-${steps.findLastIndex((least) => n >= least) + 1}`;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function make(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  }
  function draw(tag, attrs, parent, text) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    parent?.append(n);
    return n;
  }
  function panel(title, note, wide) {
    const p = make("section", `stats-panel${wide ? " wide" : ""}`);
    p.append(make("h2", "", title), make("p", "", note));
    root.append(p);
    return p;
  }

  const headlines = make("div", "headlines");
  root.append(headlines);
  const kinds = panel("Kinds of flags", matchMedia("(pointer: coarse)").matches
    ? "Bigger tiles have more flags. Tap one to list them, and again for the photos."
    : "Bigger tiles have more flags. Point at one to list them, or click for the photos.", true);
  const treemap = make("div", "treemap");
  kinds.append(treemap);
  const atlas = panel("Countries I’ve found", globalThis.innerWidth < 720 ? "Each one is filled with its national flag. Swipe to see the rest." : "Each one is filled with its national flag", true);
  const globe = make("div", "flag-map", "Loading the map…");
  atlas.append(globe);
  const spread = panel("Kinds over time", "Flags found each month, with kinds in the order I first found them", true);
  const grid = make("div", "kind-months");
  spread.append(grid);
  const climb = panel("Running total", "Every flag so far, and the trips that added the most", true);
  const line = make("div", "climb");
  climb.append(line);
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
  function open(el, { title, entries, missing }, x, y, touched) {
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
      if (touched) tip.append(make("p", "", "Tap again for the photos"));
      tip.hidden = false;
    }
    const { offsetWidth: w, offsetHeight: h } = tip;
    const beside = x + 16 + w > innerWidth - EDGE ? x - 16 - w : x + 16;
    tip.style.left = `${clamp(beside, EDGE, Math.max(EDGE, innerWidth - w - EDGE))}px`;
    tip.style.top = `${clamp(y + 16, EDGE, Math.max(EDGE, innerHeight - h - EDGE))}px`;
  }
  function opens(el, what, label = what.title.split(": ")[0]) {
    let touched = false;
    const go = () => { close(); openCards({ label, entries: what.entries }); };
    const here = () => {
      const r = el.getBoundingClientRect();
      open(el, what, r.left + Math.min(r.width / 2, 200), r.bottom - 12, touched);
    };
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.addEventListener("pointerdown", (e) => { touched = e.pointerType !== "mouse"; });
    el.addEventListener("pointermove", (e) => e.pointerType === "mouse" && open(el, what, e.clientX, e.clientY));
    el.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && close());
    el.addEventListener("focus", () => el.matches(":focus-visible") && here());
    el.addEventListener("blur", close);
    el.addEventListener("click", () => (touched && from !== el ? here() : go()));
    el.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      go();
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
      const t = opens(make("div", heat(STEPS, item.count)),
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
  new ResizeObserver(() => {
    if (treemap.clientWidth === width) return;
    drawTreemap();
    drawClimb();
    drawCountries();
  }).observe(treemap);
  document.fonts?.ready.then(drawTreemap);

  const groupBy = (entries, of) => {
    const found = new Map();
    for (const e of entries) found.set(of(e), [...(found.get(of(e)) || []), e]);
    return [...found];
  };

  // ---------- Countries ----------
  const shapeOf = new Map();   // each flag's width over height, once known
  let world = null, countries = [], states = new Set();
  const byKey = () => new Map(all.map((e) => [e.key, e]));

  // A path's pieces, each with its box. The biggest comes first.
  function pieces(d) {
    return d.split(/(?=M)/).filter(Boolean).map((part) => {
      const n = part.match(/-?[\d.]+/g).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2);
      const x = Math.min(...xs), y = Math.min(...ys);
      return { d: part, x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }).sort((a, b) => b.w * b.h - a.w * a.h);
  }
  // One flag covers the mainland and what's near it. Far-off pieces get flags of their own, or the flag would stretch to reach.
  function clusters(d) {
    const out = [];
    for (const p of pieces(d)) {
      const near = out.find((c) => {
        const reach = 0.3 * Math.max(c.main.w, c.main.h);
        return p.x < c.main.x + c.main.w + reach && p.x + p.w > c.main.x - reach &&
          p.y < c.main.y + c.main.h + reach && p.y + p.h > c.main.y - reach;
      });
      if (!near) { out.push({ main: p, d: p.d, x: p.x, y: p.y, r: p.x + p.w, b: p.y + p.h }); continue; }
      near.d += p.d;
      near.x = Math.min(near.x, p.x);
      near.y = Math.min(near.y, p.y);
      near.r = Math.max(near.r, p.x + p.w);
      near.b = Math.max(near.b, p.y + p.h);
    }
    return out;
  }
  // Some flag files only scale to their own proportions, so those are measured first.
  const measure = (url) => new Promise((done) => {
    const img = new Image();
    img.onload = img.onerror = () => { shapeOf.set(url, img.naturalWidth / img.naturalHeight || 1.5); done(); };
    img.src = url;
  });
  async function drawCountries() {
    if (!globe.clientWidth || !world || !all.length) return;
    await Promise.all(countries.filter((c) => !shapeOf.has(c.flag)).map((c) => measure(c.flag)));
    const W = Math.max(globe.clientWidth, 720);   // a phone swipes across it
    const scale = Math.min(W / world.w, 620 / world.h), left = (W - world.w * scale) / 2;
    const svg = draw("svg", { width: W, height: Math.round(world.h * scale) });
    const g = draw("g", { transform: `translate(${left} 0) scale(${scale})` }, svg);
    const seen = new Set();
    for (const s of world.shapes) {
      // Countries come before states, so the second Georgia is the state. The states show as one country here.
      const state = states.has(s.name) && (s.name !== "Georgia" || seen.has(s.name));
      seen.add(s.name);
      draw("path", { d: s.d, class: state || s.name === "District of Columbia" ? "blank joined" : "blank" }, g);
    }
    const entry = byKey(), badges = [];
    const live = countries.map((c, i) => {
      const shapes = c.outlines.map((n) => world.shapes[c.outlines.length > 1 ? "findLast" : "find"]((s) => s.name === n)).filter(Boolean);
      if (!shapes.length) return null;
      const node = draw("g", { class: "flag-land" }, g), d = shapes.map((s) => s.d).join("");
      const parts = clusters(d);
      parts.forEach((p, j) => {
        const id = `flag-clip-${i}-${j}`, w = p.r - p.x, h = p.b - p.y;
        if (j && Math.max(w, h) < 2) return;
        draw("path", { d: p.d, "clip-rule": "evenodd" }, draw("clipPath", { id }, node));
        // Stretched to the piece's box, so wide Russia and tall Peru still show every stripe.
        const ratio = shapeOf.get(c.flag), held = draw("g", { "clip-path": `url(#${id})` }, node);
        draw("image", { href: c.flag, width: ratio * 100, height: 100,
          transform: `translate(${p.x} ${p.y}) scale(${Math.max(w, 0.1) / (ratio * 100)} ${Math.max(h, 0.1) / 100})` }, held);
      });
      draw("path", { class: "edge", d }, node);
      const { main } = parts[0], x = (main.x + main.w / 2) * scale + left, y = (main.y + main.h / 2) * scale;
      if (main.w * main.h * scale * scale < 230) badges.push({ node, flag: c.flag, x, y, cx: x, cy: y });
      return [node, { title: c.name, entries: c.found.map((k) => entry.get(k)) }];
    });
    // Countries too small to make out get a little flag on the spot, nudged apart where they'd overlap.
    const small = W < 900, BW = small ? 15 : 19, BH = small ? 10 : 13;
    for (let turn = 0; turn < 60; turn++) {
      for (const [i, a] of badges.entries()) {
        for (const b of badges.slice(i + 1)) {
          const ox = BW + 2 - Math.abs(a.x - b.x), oy = BH + 2 - Math.abs(a.y - b.y);
          if (ox <= 0 || oy <= 0) continue;
          const axis = oy <= ox ? "y" : "x", move = (Math.min(ox, oy) / 2 + 0.1) * (a[axis] <= b[axis] ? 1 : -1);
          a[axis] -= move;
          b[axis] += move;
        }
      }
    }
    for (const b of badges) {
      const mark = draw("g", { class: "badge", transform: `scale(${1 / scale}) translate(${-left} 0)` }, b.node);
      if (Math.hypot(b.x - b.cx, b.y - b.cy) > BH / 2) draw("line", { x1: b.cx, y1: b.cy, x2: b.x, y2: b.y }, mark);
      const box = { x: b.x - BW / 2, y: b.y - BH / 2, width: BW, height: BH };
      draw("image", { href: b.flag, ...box, preserveAspectRatio: "none" }, mark);
      draw("rect", box, mark);
      g.append(b.node);   // above the bigger countries
    }
    for (const c of live.filter(Boolean)) {
      opens(...c);
      c[0].setAttribute("tabindex", "-1");   // the Country tile lists the same flags for keyboards
      c[0].setAttribute("aria-label", c[1].title);
    }
    const fresh = !globe.querySelector("svg");
    globe.replaceChildren(svg);
    if (fresh) globe.scrollLeft = (W - globe.clientWidth) * 0.55;   // Europe and Africa first
  }

  // ---------- Headline numbers ----------
  function showHeadlines(entries) {
    const dates = entries.map((e) => e.photo.date), wait = longestWait(dates);
    const [best, found] = groupBy(entries, (e) => e.photo.date).reduce((a, b) => (b[1].length > a[1].length ? b : a));
    const where = groupBy(found, (e) => e.photo.place).sort((a, b) => b[1].length - a[1].length)[0][0];
    headlines.replaceChildren(...[
      [entries.length, "flags found", `since ${showDate([...dates].sort()[0])}`],
      [new Set(dates).size, "days with a find", ""],
      [found.length, "on the best day", [where, showDate(best)].filter(Boolean).join(", ")],
      [wait.days, "days, the longest dry spell", wait.from ? `${showDate(wait.from)} to ${showDate(wait.to)}` : ""],
    ].map(([n, what, note]) => {
      const h = make("div", "headline");
      h.append(make("b", "", String(n)), make("span", "", what), make("small", "", note));
      return h;
    }));
  }

  // ---------- Kinds by month ----------
  const monthName = (m, opts) => showDate(`${m}-01`, opts);
  function showMonths(entries) {
    const dates = entries.map((e) => e.photo.date).sort();
    const months = monthsBetween(dates[0], dates.at(-1));
    grid.style.setProperty("--months", months.length);
    const head = [make("span")];
    months.forEach((m, i) => {
      const h = make("span", i === months.length - 1 ? "month last" : "month");
      h.append(make("span", "long", monthName(m, { month: "short" })), make("span", "short", monthName(m, { month: "narrow" })));
      if (!i || m.endsWith("-01")) h.append(make("b", "", m.slice(0, 4)));
      head.push(h);
    });
    const firstDate = (g) => g.entries.map((e) => e.photo.date).sort()[0];
    const rows = [...groups].sort((a, b) => firstDate(a).localeCompare(firstDate(b)) || b.count - a.count);
    grid.replaceChildren(...head, ...rows.flatMap((g) => {
      const name = opens(make("div", "kind-name", g.kind), { title: `${g.kind}: ${count(g.count)}`, entries: g.entries });
      name.setAttribute("aria-label", `${g.kind}, ${count(g.count)}`);
      const byMonth = new Map(groupBy(g.entries, (e) => e.photo.date.slice(0, 7)));
      return [name, ...months.map((m) => {
        const found = byMonth.get(m);
        if (!found) return make("span", "none");
        const when = `${g.kind}, ${monthName(m, { month: "short", year: "numeric" })}`;
        const c = opens(make("div", heat(MONTH_STEPS, found.length), String(found.length)),
          { title: `${when}: ${count(found.length)}`, entries: found });
        c.tabIndex = -1;   // the kind's name covers its months for keyboards
        c.setAttribute("aria-label", `${when}, ${count(found.length)}`);
        return c;
      })];
    }));
  }

  // ---------- Running total ----------
  let all = [];
  function drawClimb() {
    const W = line.clientWidth;
    if (!W || !all.length) return;
    const H = W < 560 ? 260 : 320, L = 34, R = 12, T = 14, B = 24;
    const byDay = groupBy(all, (e) => e.photo.date).sort((a, b) => a[0].localeCompare(b[0]));
    const start = dayNumber(`${byDay[0][0].slice(0, 7)}-01`), end = dayNumber(byDay.at(-1)[0]);
    const X = (d) => L + ((d - start) / Math.max(1, end - start)) * (W - L - R);
    const top = Math.ceil(all.length / 50) * 50, Y = (n) => T + (1 - n / top) * (H - T - B);
    const svg = draw("svg", { width: W, height: H, role: "img", "aria-label": `Running total, reaching ${count(all.length)}` });
    for (let n = 0; n <= top; n += 50) {
      draw("line", { class: "climb-grid", x1: L, x2: W - R, y1: Y(n), y2: Y(n) }, svg);
      draw("text", { class: "climb-tick", x: L - 8, y: Y(n) + 4, "text-anchor": "end" }, svg, String(n));
    }
    for (const m of monthsBetween(byDay[0][0], byDay.at(-1)[0])) {
      if (!/-(01|04|07|10)$/.test(m) || X(dayNumber(`${m}-01`)) > W - R - 20) continue;
      const jan = m.endsWith("-01");
      draw("text", { class: "climb-tick", x: X(dayNumber(`${m}-01`)), y: H - 6, "text-anchor": "start" }, svg,
        jan ? m.slice(0, 4) : monthName(m, { month: "short" }));
    }
    let n = 0, path = `M${X(start)},${Y(0)}`;
    const points = byDay.map(([date, found]) => {
      n += found.length;
      path += `H${X(dayNumber(date)).toFixed(1)}V${Y(n).toFixed(1)}`;
      return { date, found, total: n, x: X(dayNumber(date)) };
    });
    draw("path", { class: "climb-fill", d: `${path}V${Y(0)}Z` }, svg);
    draw("path", { class: "climb-line", d: path }, svg);
    for (const t of flagTrips(all)) {
      const after = points.findLast((p) => p.date <= t.to).total;
      draw("text", { class: "climb-trip", x: X(dayNumber(t.from)) - 8, y: Y(after) + 4, "text-anchor": "end" }, svg,
        `${t.place.split(",")[0]} +${t.entries.length}`);
    }
    const dot = draw("circle", { class: "climb-dot", r: 5, visibility: "hidden" }, svg);
    line.replaceChildren(svg);

    const near = (e) => {
      const x = e.clientX - svg.getBoundingClientRect().left;
      return points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
    };
    const list = (p) => ({ title: `${showDate(p.date)}: ${p.total} so far, ${p.found.length} that day`, entries: p.found });
    const point = (e, touched) => {
      const p = near(e);
      if (from !== line || at !== p) { close(); at = p; }
      dot.setAttribute("cx", p.x);
      dot.setAttribute("cy", Y(p.total));
      dot.setAttribute("visibility", "visible");
      open(line, list(p), e.clientX, e.clientY, touched);
      return p;
    };
    let at = null, touched = false;
    svg.onpointerdown = (e) => { touched = e.pointerType !== "mouse"; };
    svg.onpointermove = (e) => e.pointerType === "mouse" && point(e);
    svg.onpointerleave = (e) => {
      if (e.pointerType !== "mouse") return;
      close();
      dot.setAttribute("visibility", "hidden");
    };
    svg.onclick = (e) => {
      const again = from === line && at === near(e);
      if (touched && !again) { point(e, true); return; }
      const p = near(e);
      close();
      openCards({ label: showDate(p.date), entries: p.found });
    };
  }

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
    const entry = byKey();
    const share = (s) => s.found.length / s.total;
    setRows.replaceChildren(...[...list].sort((a, b) => share(b) - share(a) || a.total - b.total).map((s) => {
      const bar = make("span", "stat-bar track"), fill = make("i");
      fill.style.width = `${share(s) * 100}%`;
      bar.append(fill);
      const note = `${s.found.length} of ${s.total}`;
      return row(s.name, `${note} · ${Math.round(share(s) * 100)}%`, bar,
        { title: `${s.name}: ${note}`, entries: s.found.map((k) => entry.get(k)), missing: s.missing });
    }));
  }

  function loadMap(outlines) {
    world = outlines.world;
    drawCountries();
  }
  function show({ entries, sets: list, countries: found }) {
    countries = found;
    const us = list.find((s) => s.name === "U.S. states");
    states = new Set([...us.missing, ...us.found.map((k) => entries.find((e) => e.key === k).name)]);
    groups = groupBy(entries, (e) => e.kind)
      .map(([kind, found]) => ({ kind, count: found.length, entries: found }))
      .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind));
    all = entries;
    drawTreemap();
    drawClimb();
    drawCountries();
    showHeadlines(entries);
    showMonths(entries);
    showDays(entries);
    showSets(entries, list);
  }
  return { show, loadMap };
}
