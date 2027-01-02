// The gallery's map: a heatmap of where the flags were found. The world opens into a state or country, split into its
// towns, counties or provinces, and Massachusetts opens once more into Greater Boston.
function flagMap(root, { flagList, onChange }) {
  const STEPS = [1, 2, 5, 13, 36];   // the fewest flags that earn each shade
  const shade = (n) => STEPS.findLastIndex((least) => n >= least) + 1;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const touch = matchMedia("(pointer: coarse)");
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const flags = (n) => `${n} ${n === 1 ? "flag" : "flags"}`;

  function make(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  }
  function draw(tag, attrs, parent) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent?.append(n);
    return n;
  }
  function button(className, text, onClick) {
    const b = make("button", className, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  const title = make("h2", "", "Where I found the flags");
  const crumbs = make("nav", "map-crumbs");
  crumbs.setAttribute("aria-label", "Map");
  const stage = make("div", "map-stage");
  const legend = make("div", "map-legend", "Flags found");
  STEPS.forEach((least, i) => {
    const next = STEPS[i + 1];
    const item = make("span", "", !next ? `${least}+` : next - 1 === least ? `${least}` : `${least}–${next - 1}`);
    item.prepend(make("i", `heat-${i + 1}`));
    legend.append(item);
  });
  const chips = make("div", "map-chips");
  chips.setAttribute("role", "group");
  root.append(title, crumbs, stage, legend, chips);
  const pen = document.createElement("canvas").getContext("2d");

  let map = null, places = {}, entries = [];
  let region = null, area = null, pick = null;
  let spots = [];   // what can be pointed at now: { key, name, count, entries, box, go }

  const spotOf = (e) => places[e.photo.place] || {};
  const inArea = (name, part) => map.areas[name].parts.includes(part);
  const inView = (e) => {
    const s = spotOf(e);
    return (!region || s.region === region) && (!area || inArea(area, s.part));
  };
  const areaOf = (part) => !area && Object.keys(map.areas).find((a) => map.areas[a].region === region && inArea(a, part));
  let everywhere = null;
  const LOOSE = "";   // the key for flags whose place is only a state or country

  // ---------- Moving around ----------
  function go(to, from) {
    region = to.region || null;
    area = to.area || null;
    pick = null;
    render(from || "out");
    onChange();
  }
  function choose(key) {
    pick = pick === key ? null : key;
    render();
    onChange();
  }

  // ---------- Counting ----------
  // Flags by shape in this view: Map(shape name → { name, count }).
  function tally() {
    const found = new Map();
    for (const e of entries.filter(inView)) {
      const s = spotOf(e);
      const key = region ? s.part || LOOSE : s.region;
      if (key === undefined) continue;
      if (!found.has(key)) found.set(key, { names: new Set(), count: 0, entries: [] });
      found.get(key).names.add(region ? s.label || s.part : s.region);
      found.get(key).count += 1;
      found.get(key).entries.push(e);
    }
    for (const f of found.values()) f.name = [...f.names].join(", ");
    return found;
  }

  // ---------- Labels ----------
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
    * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

  // Writes each name inside its shape if it fits, else in the nearest clear space, with a line back to the shape.
  function label(svg, list, W, H, taken) {
    const size = W < 600 ? 12 : 14;
    pen.font = `700 ${size}px ${getComputedStyle(root).fontFamily}`;
    for (const s of [...list].sort((a, b) => b.count - a.count)) {
      const text = `${s.name} ${s.count}`, w = pen.measureText(text).width + 6, h = size + 5;
      const at = (x, y) => ({ x: x - w / 2, y: y - h / 2, w, h });
      const inside = at(s.x, s.y);
      let best = null;
      // Room is measured with widths cut to a third, as the outlines were.
      if (Math.hypot(w / 6, size / 2.6) < s.room && !taken.some((t) => overlap(t, inside))) best = { box: inside, cost: 0, inside: true };
      else {
        const spread = [s.box.w / 2, s.box.h / 2], cx = s.box.x + spread[0], cy = s.box.y + spread[1];
        for (const gap of [5, 18, 36, 60, 90]) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]]) {
            const reach = dx && dy ? gap * 0.7 : gap;
            const box = at(cx + dx * (spread[0] + reach + w / 2), cy + dy * (spread[1] + reach + h / 2));
            if (box.x < 2 || box.y < 2 || box.x + w > W - 2 || box.y + h > H - 2 || taken.some((t) => overlap(t, box))) continue;
            const covers = list.reduce((sum, o) => sum + overlap(o.box, box), 0);
            const cost = gap + covers / 12;
            if (!best || cost < best.cost) best = { box, cost, apart: gap > 5 || (dx && dy) || covers > 0 };
          }
        }
      }
      if (!best) continue;
      taken.push(best.box);
      const x = best.box.x + w / 2, y = best.box.y + h / 2;
      if (best.apart) {
        draw("line", { class: "map-lead", x1: s.x, y1: s.y, x2: clamp(s.x, best.box.x, best.box.x + w), y2: clamp(s.y, best.box.y, best.box.y + h) }, svg);
        draw("circle", { class: "map-end", cx: s.x, cy: s.y, r: 2.5 }, svg);
      }
      const t = draw("text", { class: best.inside ? `map-name on-${shade(s.count)}` : "map-name out", x, y, "font-size": size }, svg);
      t.textContent = text;
    }
  }

  // ---------- Drawing ----------
  function render(from) {
    if (!map || !root.clientWidth) return;
    const found = tally();
    const total = [...found.values()].reduce((n, f) => n + f.count, 0);
    const scene = area ? map.areas[area] : region ? map.regions[region] : map.world;
    const whole = region && !area && [...found.keys()].every((k) => k === LOOSE);   // nothing says where in the region
    const W = stage.clientWidth, tallest = clamp(innerHeight * (W < 600 ? 0.5 : 0.68), 300, 620);

    const svg = draw("svg", { "aria-hidden": "true" });
    const land = draw("g", { class: "map-land" }, svg);
    stage.replaceChildren(svg);
    flagList.close();
    const shapes = new Map();
    for (const s of scene.shapes) {
      const n = whole ? total : found.get(s.name)?.count || 0;
      const el = draw("path", { d: s.d, class: `heat-${n ? shade(n) : 0}` }, land);
      if (n && !whole) el.classList.add("live");
      el.__name = s.name;
      shapes.set(s.name, { ...s, el });
    }

    const chosen = !whole && shapes.get(pick)?.el;
    if (chosen) {
      chosen.classList.add("on");
      land.append(chosen);   // on top, so its neighbors don't cover its outline
    }

    // A phone is too narrow for the whole world, so it shows the stretch with flags.
    let view = { x: 0, y: 0, w: scene.w, h: scene.h };
    if (!region && W < 600 && found.size) {
      const boxes = [...found.keys()].map((k) => shapes.get(k).el.getBBox());
      const x = Math.min(...boxes.map((b) => b.x)) - 20, y = Math.min(...boxes.map((b) => b.y)) - 10;
      view = { x, y, w: Math.max(...boxes.map((b) => b.x + b.width)) + 20 - x, h: Math.max(...boxes.map((b) => b.y + b.height)) + 30 - y };
    }
    const scale = Math.min(W / view.w, tallest / view.h), H = Math.round(view.h * scale);
    const left = (W - view.w * scale) / 2 - view.x * scale, top = -view.y * scale;
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    land.setAttribute("transform", `translate(${left} ${top}) scale(${scale})`);
    const place = (b) => ({ x: b.x * scale + left, y: b.y * scale + top, w: b.width * scale, h: b.height * scale });

    spots = [];
    for (const [key, f] of found) {
      const s = shapes.get(key);
      if (!s || whole) continue;
      const spot = { key, el: s.el, room: s.room * scale, name: f.name, count: f.count, entries: f.entries, mark: make("i"), box: place(s.el.getBBox()), x: s.at[0] * scale + left, y: s.at[1] * scale + top };
      spot.area = region && areaOf(key);
      spot.go = region ? () => choose(key) : () => go({ region: key }, spot.box);
      spots.push(spot);
    }
    // With nothing closer to pick, the whole region lists its flags.
    everywhere = whole && { name: region, count: total, entries: entries.filter(inView), mark: make("i") };
    // A country too small to see gets a dot, if nothing else is right beside it.
    for (const s of spots) {
      const lonely = spots.every((o) => o === s || Math.hypot(o.x - s.x, o.y - s.y) > 16);
      if (Math.max(s.box.w, s.box.h) > 6 || !lonely) continue;
      draw("circle", { class: `map-dot heat-${shade(s.count)}`, cx: s.x, cy: s.y, r: 5 }, svg);
      s.box = { x: s.x - 5, y: s.y - 5, w: 10, h: 10 };
    }

    const taken = [];
    if (region && !area) Object.keys(map.areas).filter((a) => map.areas[a].region === region).forEach(openArea);
    label(svg, spots.filter((s) => !s.area && (region || s.count >= 10)), W, H, taken);

    // Greater Boston reads as one place you can open: a box around it, and a button beside that.
    function openArea(name) {
      const members = spots.filter((s) => s.area === name);
      if (!members.length) return;
      const count = members.reduce((n, s) => n + s.count, 0);
      const here = { name, count, entries: members.flatMap((s) => s.entries), mark: make("i") };
      const all = map.areas[name].parts.map((p) => place(shapes.get(p).el.getBBox()));
      const x0 = Math.min(...all.map((b) => b.x)), x1 = Math.max(...all.map((b) => b.x + b.w));
      const y0 = Math.min(...all.map((b) => b.y)), y1 = Math.max(...all.map((b) => b.y + b.h));
      // Half pixels keep a thin line crisp.
      const side = Math.round(Math.max(x1 - x0, y1 - y0)) + 4;
      const box = { x: Math.round((x0 + x1 - side) / 2) + 0.5, y: Math.round((y0 + y1 - side) / 2) + 0.5, w: side, h: side };
      const line = draw("rect", { class: "map-area", x: box.x, y: box.y, width: side, height: side }, svg);
      const open = () => go({ region, area: name }, box);
      const b = lists(button("map-open", "", open), here);
      const words = make("span");
      words.append(make("b", "", `${name} ${count}`), make("small", "", touch.matches ? "Tap to zoom in" : "Click to zoom in"));
      const lens = draw("svg", { viewBox: "0 0 20 20", "aria-hidden": "true" }, b);
      draw("path", { d: "M8.5 2.5a6 6 0 1 1 0 12a6 6 0 0 1 0-12M13 13l5 5M8.5 6v5M6 8.5h5" }, lens);
      b.append(words);
      stage.append(b);
      const w = b.offsetWidth, h = b.offsetHeight, cy = box.y + box.h / 2;
      const choices = [[box.x + box.w + 34, cy - h / 2], [clamp(box.x + (box.w - w) / 2, 2, W - w - 2), box.y + box.h + 18], [box.x - w - 24, box.y + box.h + 22], [W - w - 4, 4]];
      const [x, y] = choices.find(([px, py]) => px >= 2 && px + w <= W - 2 && py >= 2 && py + h <= H - 2) || choices.at(-1);
      b.style.left = `${x}px`;
      b.style.top = `${y}px`;
      const tx = clamp(box.x + side / 2, x, x + w), ty = clamp(cy, y, y + h);
      draw("line", { class: "map-lead to-area", x1: clamp(tx, box.x, box.x + side), y1: clamp(ty, box.y, box.y + side), x2: tx, y2: ty }, svg);
      taken.push({ x, y, w, h }, box);
      for (const s of members) s.go = open;
      spots = spots.filter((s) => s.area !== name);
      spots.push(...members.map((s) => ({ ...s, ...here, line })));
    }

    renderCrumbs(total);
    renderChips(found, whole);
    if (from) arrive(svg, from, W, H);
  }

  // The new map grows out of the shape that was clicked, or settles back from closer up.
  function arrive(svg, from, W, H) {
    if (still.matches) return;
    const start = from === "out" ? "scale(1.25)" : "scale(0.55)";
    svg.style.transformOrigin = from === "out" ? "50% 50%"
      : `${clamp(from.x + from.w / 2, 0, W)}px ${clamp(from.y + from.h / 2, 0, H)}px`;
    svg.animate([{ transform: start, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
  }

  function renderCrumbs(total) {
    const steps = [["World", {}], ...(region ? [[region, { region }]] : []), ...(area ? [[area, { region, area }]] : [])];
    crumbs.replaceChildren();
    steps.forEach(([name, to], i) => {
      if (i) crumbs.append(make("span", "", "›"));
      const last = i === steps.length - 1;
      const step = last ? make("b", "", name) : button("", name, () => go(to));
      if (last) step.setAttribute("aria-current", "page");
      crumbs.append(step);
    });
    crumbs.append(make("span", "", region ? flags(total) : touch.matches ? "Tap a place to see its flags" : "Click a place to see its flags"));
  }

  // The same places as a list: easier to hit than Rhode Island, and the way in for keyboards and screen readers.
  function renderChips(found, whole) {
    const list = new Map();
    for (const s of spots) list.set(s.line ? s.name : s.key, { name: s.name, count: s.count, entries: s.entries, go: s.go, opens: !region || !!s.line, key: s.key });
    const loose = region && !whole && found.get(LOOSE);
    const items = [...list.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    if (loose) items.push({ name: `Somewhere in ${region}`, count: loose.count, entries: loose.entries, go: () => choose(LOOSE), key: LOOSE });
    chips.setAttribute("aria-label", region ? `Places in ${area || region}` : "States and countries");
    const old = [...chips.children].indexOf(document.activeElement);
    chips.replaceChildren(...items.map((it) => {
      const b = lists(button("map-chip", it.name, it.go), it);
      b.append(make("span", "", String(it.count)));
      if (!it.opens) b.setAttribute("aria-pressed", String(pick === it.key));
      return b;
    }));
    if (old >= 0) chips.children[Math.min(old, chips.children.length - 1)]?.focus();
  }

  // ---------- Pointing ----------
  const list = (s, x, y) => flagList.open(s.mark, { title: `${s.name}: ${flags(s.count)}`, entries: s.entries }, x, y);
  // A button that lists its flags while it's pointed at or reached by keyboard.
  function lists(b, place) {
    const s = { ...place, mark: b };
    b.addEventListener("pointermove", (e) => e.pointerType === "mouse" && list(s, e.clientX, e.clientY));
    b.addEventListener("pointerleave", () => flagList.close());
    b.addEventListener("focus", () => {
      const r = b.getBoundingClientRect();
      if (b.matches(":focus-visible")) list(s, r.left, r.bottom - 8);
    });
    b.addEventListener("blur", () => flagList.close());
    return b;
  }

  // The shape under the pointer, or the nearest one with flags: some states are a few pixels wide.
  function under(e) {
    const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const away = (s) => Math.hypot(Math.max(s.box.x - x, 0, x - s.box.x - s.box.w), Math.max(s.box.y - y, 0, y - s.box.y - s.box.h));
    const name = e.target.classList?.contains("live") && e.target.__name;
    const hit = name && spots.find((s) => s.key === name);
    if (hit) return hit;
    const reach = touch.matches ? 18 : 8;
    const tiny = spots.filter((s) => Math.max(s.box.w, s.box.h) < 24 && away(s) < reach);
    return tiny.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] || null;
  }
  stage.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || e.target.closest(".map-open")) return;
    const s = under(e) || (everywhere && e.target.closest(".map-land path") && everywhere);
    stage.classList.toggle("pointing", !!s?.go);
    stage.querySelectorAll(".hot").forEach((n) => n.classList.remove("hot"));
    if (!s) { flagList.close(); return; }
    if (s.line) s.line.classList.add("hot");
    else s.el?.classList.add("hot");
    list(s, e.clientX, e.clientY);
  });
  stage.addEventListener("pointerleave", () => flagList.close());
  stage.addEventListener("click", (e) => { if (!e.target.closest(".map-open")) under(e)?.go(); });

  let width = 0;
  new ResizeObserver(() => {
    if (root.clientWidth && root.clientWidth !== width) render();
    width = root.clientWidth;
  }).observe(root);
  document.fonts?.ready.then(() => render());

  return {
    load(outlines, where) { map = outlines; places = where; },
    show(list) { entries = list; render(); },
    // The flags to list under the map: none for the whole world, which has the other views.
    picked: (list) => (!map || !region ? [] : list.filter((e) => inView(e) && (pick === null || (spotOf(e).part || LOOSE) === pick))),
    get open() { return !!region; },
  };
}
