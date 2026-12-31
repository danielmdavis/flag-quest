// The gallery's histogram: one stack of little flags per month. Flags near the pointer swell like a lens,
// and the one under it springs open into its photo.
function flagChart(root, { photoUrl, showDate, zoom }) {
  const LENS = 0.63;        // how much the lens adds to a flag's size at its center
  const EDGE = 80;          // room around the plot for flags the lens pushes out of it
  const GAP = 2;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function make(tag, className) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    return n;
  }

  const plot = make("div", "chart-plot");
  // The flags are drawn on one canvas, which stays smooth with hundreds of them. Unseen buttons carry focus and names.
  const canvas = make("canvas", "chart-flags"), ink = canvas.getContext("2d");
  const peek = make("div", "peek");
  const frame = make("div", "peek-photo");
  const text = make("div", "peek-text");
  const [name, kind, where] = ["name", "stats", "stats"].map((c) => text.appendChild(make("div", c)));
  peek.append(frame, text);
  peek.setAttribute("aria-hidden", "true");
  const ruler = make("div", "chart-ruler");
  root.append(plot, peek, ruler);

  // Every column of flags: how much it swells and how far it leans, each on a spring.
  let cols = [];
  let cells = [], bars = [], box = null, shown = new Set();
  let active = null, side = 1, accent = "";
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, on: false, power: 0 };
  // The open photo's rectangle and how far open it is, each on its own spring.
  const card = Object.fromEntries(["x", "y", "w", "h", "open"].map((k) => [k, { v: 0, speed: 0, to: 0 }]));

  // ---------- Springs ----------
  function spring(s, stiffness, damping, dt) {
    s.speed += (stiffness * (s.to - s.v) - damping * s.speed) * dt;
    s.v += s.speed * dt;
    const done = Math.abs(s.to - s.v) < 0.002 * Math.max(1, Math.abs(s.to)) && Math.abs(s.speed) < 0.02 * Math.max(1, Math.abs(s.to));
    if (done || still.matches) { s.v = s.to; s.speed = 0; }
    return !done;
  }

  let frameId = 0, last = 0;
  const wake = () => { if (!frameId) { last = performance.now(); frameId = requestAnimationFrame(tick); } };

  function tick(now) {
    frameId = 0;
    const elapsed = Math.min(0.05, (now - last) / 1000);
    last = now;
    let moving = false;
    // Small fixed steps keep the springs steady on slow frames.
    const steps = Math.max(1, Math.ceil(elapsed / 0.008));
    for (let i = 0; i < steps; i++) moving = step(elapsed / steps, now);
    draw();
    if (moving) wake();
  }

  function step(dt, now) {
    let moving = false;
    const follow = still.matches ? 1 : 1 - Math.exp(-dt * 26);
    pointer.x += (pointer.tx - pointer.x) * follow;
    pointer.y += (pointer.ty - pointer.y) * follow;
    const power = pointer.on ? 1 : 0;
    pointer.power += (power - pointer.power) * (still.matches ? 1 : 1 - Math.exp(-dt * 13));
    if (Math.abs(power - pointer.power) > 0.002 || Math.hypot(pointer.tx - pointer.x, pointer.ty - pointer.y) > 0.1) moving = true;
    // Only the column under the pointer swells. The ones right beside it stir a little; the rest stay put.
    cols.forEach((col, i) => {
      const off = active ? i - active.col : Infinity;
      col.swell.to = off === 0 ? 1 : Math.abs(off) === 1 ? 0.18 : 0;
      col.lean.to = Math.abs(off) === 1 ? off * 0.14 : 0;
      const a = spring(col.swell, 260, 27, dt), b = spring(col.lean, 260, 27, dt);
      if (a || b) moving = true;
    });
    for (const c of cells) {
      if (now < c.wait) { moving = true; continue; }
      const x = spring(c.x, 230, 24, dt), y = spring(c.y, 230, 24, dt), size = spring(c.size, 320, 26, dt);
      // Falling flags bounce off whatever they land on.
      if (c.y.v > c.y.to && c.y.speed > 0) { c.y.v = c.y.to; c.y.speed *= -0.3; }
      if (x || y || size) moving = true;
    }
    for (const k of ["x", "y", "w", "h"]) if (spring(card[k], 260, 25, dt)) moving = true;
    if (spring(card.open, 300, active ? 23 : 34, dt)) moving = true;
    return moving;
  }

  // Each flag is drawn once at its small and swollen sizes, then only copied.
  function paint(c) {
    if (!box || !c.img.complete || !c.img.naturalWidth) return;
    const { naturalWidth: iw, naturalHeight: ih } = c.img;
    // Every flag keeps its own proportions. They share a height, unless a long one would hit the next stack.
    const shape = iw / ih, long = Math.min(shape, box.longest);
    c.w = box.iconH * long;
    c.h = c.w / shape;
    const odd = shape < 0.95;   // Nepal: its outline isn't a rectangle, so don't frame it
    c.art = [1, 1 + LENS].map((scale) => {
      const art = make("canvas"), g = art.getContext("2d");
      const w = art.width = Math.ceil(c.w * scale * box.dpr), h = art.height = Math.ceil(c.h * scale * box.dpr);
      const line = box.dpr * 0.8;
      g.imageSmoothingQuality = "high";
      if (!odd) {
        g.beginPath();
        g.roundRect(0, 0, w, h, h * 0.09);
        g.clip();
      }
      g.drawImage(c.img, 0, 0, w, h);
      if (!odd) {
        g.strokeStyle = "#0007";
        g.lineWidth = line * 2;
        g.stroke();
      }
      return art;
    });
  }

  function draw() {
    if (!box) return;
    ink.setTransform(box.dpr, 0, 0, box.dpr, EDGE * box.dpr, EDGE * box.dpr);
    ink.clearRect(-EDGE, -EDGE, box.w + 2 * EDGE, box.h + 2 * EDGE);
    ink.imageSmoothingQuality = "high";
    const R = box.lens;
    for (const c of cells) {
      let x = c.x.v, y = c.y.v, s = 1;
      const { swell, lean } = cols[c.col] || cols[0];
      const D = LENS * Math.max(0, swell.v);
      const dy = y - pointer.y, far = Math.abs(dy), d = Math.min(1, far / R);
      if (D > 0.001) {
        s = 1 + D * (1 - d * d) ** 2;
        if (dy < 0) {
          // Upward the stack grows into the empty space above it. A stack with none squeezes its far flags instead.
          const growth = D * R * 8 / 15, spare = box.h - c.bar.height + 20;
          const squeeze = clamp((growth - spare) / growth, 0, 1);
          const grown = far + D * R * (d - 2 * d ** 3 / 3 + d ** 5 / 5);
          const squeezed = d < 1 ? (D + 1) * far / (D * d + 1) : far;
          y = pointer.y - grown - (squeezed - grown) * squeeze;
        } else {
          const floor = Math.max(1, Math.min(R, box.h - pointer.y));
          if (far < floor) y = pointer.y + (D + 1) * far / (D * far / floor + 1);
        }
        y = Math.min(y, box.h - box.iconH * s / 2);
      }
      x += lean.v * box.iconW;
      const scale = Math.max(0, c.size.v) * s;
      c.at = { x, y, scale };
    }
    // Swollen flags go on top, the one that's open last.
    const order = cells.filter((c) => c.art && c.at.scale > 0.02).sort((a, b) => (a === active) - (b === active) || a.at.scale - b.at.scale);
    for (const c of order) {
      const { x, y, scale } = c.at, w = c.w * scale, h = c.h * scale;
      if (c === active) {
        ink.fillStyle = accent;
        ink.beginPath();
        ink.roundRect(x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8, h * 0.09 + 4);
        ink.fill();
      }
      ink.drawImage(c.art[scale > 1.05 ? 1 : 0], x - w / 2, y - h / 2, w, h);
    }
    bars.forEach((bar, i) => {
      const top = Math.min(box.h, ...bar.up.map((c) => c.at.y - box.iconH * c.at.scale / 2));
      const spot = `translate(${(box.slot * (i + 0.5)).toFixed(1)}px, ${(top - 6).toFixed(1)}px) translate(-50%, -100%)`;
      if (spot !== bar.spot) bar.count.style.transform = bar.spot = spot;
    });
    // Grow the photo out of the flag itself.
    const o = card.open.v;
    const from = active || peek.from;
    if (o < 0.01 || !from) { peek.style.visibility = "hidden"; return; }
    const t = Math.min(1, o), mix = (a, b) => a + (b - a) * o;
    const w0 = (from.w || box.iconW) * from.at.scale, h0 = (from.h || box.iconH) * from.at.scale;
    const w = Math.max(1, mix(w0, card.w.v)), h = Math.max(1, mix(h0, card.h.v));
    peek.style.visibility = "visible";
    peek.style.opacity = Math.min(1, t * 2.5);
    peek.style.width = `${w}px`;
    peek.style.height = `${h}px`;
    peek.style.transform = `translate(${mix(from.at.x, card.x.v) - w / 2}px, ${mix(from.at.y, card.y.v) - h / 2}px)`;
    text.style.opacity = clamp((t - 0.6) / 0.4, 0, 1);
  }

  // ---------- Layout ----------
  function layout() {
    const W = plot.clientWidth;
    if (!W || !bars.length) return;
    const top = root.getBoundingClientRect().top + scrollY;
    // Phone browsers lay their bars over the page, so go by the height that's left when those bars are showing.
    const seen = Math.min(innerHeight, ruler.offsetHeight || innerHeight);
    let H = clamp(seen - top - 96, 280, 760);
    const most = Math.max(...bars.map((b) => b.cells.length));
    const slot = W / bars.length;
    const room = slot * 0.92;
    const head = 24;        // for the count above the tallest stack
    let best = null;
    for (let across = 1; across <= 5; across++) {
      const rows = Math.ceil(most / across);
      const iconH = Math.min((room - GAP * (across - 1)) / across / 1.5, (H - head) / rows - GAP, 40);
      if (!best || iconH > best.iconH) best = { across, iconH };
    }
    const { across, iconH } = best, iconW = iconH * 1.5;
    // Narrow screens keep the flags small, so a full-height plot would only push the dates off the bottom.
    if (W < 600) H = Math.min(H, Math.max(400, Math.ceil(most / across) * (iconH + GAP) + head));
    const old = box, dpr = Math.min(3, devicePixelRatio || 1);
    box = { dpr, w: W, h: H, slot, across, iconH, iconW, longest: across === 1 ? clamp((slot - 8) / iconH, 1.5, 2) : 1.5, lens: clamp(iconH * 6.5, 70, 170) };
    plot.style.height = `${H}px`;
    if (!old || old.w !== W || old.h !== H || old.dpr !== dpr) {
      canvas.width = (W + 2 * EDGE) * dpr;
      canvas.height = (H + 2 * EDGE) * dpr;
      canvas.style.width = `${W + 2 * EDGE}px`;
      canvas.style.height = `${H + 2 * EDGE}px`;
    }
    if (!old || old.iconH !== iconH || old.longest !== box.longest || old.dpr !== dpr) cells.forEach(paint);
    root.classList.toggle("tight", slot < 30);
    if (cols.length !== bars.length * across) {
      const rest = () => ({ v: 0, speed: 0, to: 0 });
      cols = Array.from({ length: bars.length * across }, () => ({ swell: rest(), lean: rest() }));
    }
    bars.forEach((bar, i) => {
      const up = bar.cells.filter((c) => shown.has(c.entry.key));
      const left = slot * (i + 0.5) - (across * (iconW + GAP) - GAP) / 2 + iconW / 2;
      up.forEach((c, n) => {
        c.row = Math.floor(n / across);
        c.col = i * across + n % across;
        c.x.to = left + (n % across) * (iconW + GAP);
        c.y.to = H - iconH / 2 - c.row * (iconH + GAP);
        c.size.to = 1;
      });
      bar.cells.filter((c) => !shown.has(c.entry.key)).forEach((c) => { c.size.to = 0; });
      bar.up = up;
      bar.height = Math.ceil(up.length / across) * (iconH + GAP);
      bar.count.textContent = up.length || "";
      bar.label.style.left = `${slot * (i + 0.5)}px`;
    });
  }

  // ---------- The open photo ----------
  const fetched = new Set();
  function fetchPhoto(id) {
    if (fetched.has(id)) return;
    fetched.add(id);
    new Image().src = photoUrl(id);
  }

  // The box takes the photo's own shape (extreme ones come trimmed). Every photo gets about the same area.
  function place() {
    const { shape } = active.entry.photo;
    const size = clamp(innerHeight * 0.42, 190, 370);
    const widest = Math.min(box.w * 0.7, 560), tallest = clamp(box.h - 100, 170, 480);
    const w = Math.max(150, Math.min(size * Math.sqrt(shape), widest, tallest * shape));
    // The caption takes whatever height its words need at that width.
    text.style.width = `${w}px`;
    const words = text.offsetHeight, h = w / shape + words;
    frame.style.bottom = `${words}px`;
    const gap = box.iconW * (1 + LENS) / 2 + 26;
    // Sit beside the flag, on whichever side hides the least of the other stacks. Prefer not to switch sides.
    const options = [1, -1].map((dir) => {
      const near = active.x.to + dir * gap, far = near + dir * w;
      const l = Math.min(near, far), r = Math.max(near, far);
      const over = bars.filter((b, i) => box.slot * (i + 1) > l && box.slot * i < r).map((b) => b.height);
      const clear = box.h - Math.max(0, ...over) - 26 - h;
      const y = clamp(Math.min(active.y.to - h / 2, clear), -10, box.h - h);
      const outside = Math.max(0, -l, r - box.w);
      return { dir, x: clamp((l + r) / 2, w / 2, box.w - w / 2), y: y + h / 2, cost: outside * 20 + Math.max(0, y - clear) + (dir === side ? 0 : 70) };
    });
    const best = options[0].cost <= options[1].cost ? options[0] : options[1];
    side = best.dir;
    Object.assign(card.x, { to: best.x });
    Object.assign(card.y, { to: best.y });
    Object.assign(card.w, { to: w });
    Object.assign(card.h, { to: h });
  }

  function open(c) {
    if (c === active) return;
    active?.bar.label.classList.remove("on");
    if (!c) {
      peek.from = active;
      active = null;
      card.open.to = 0;
      return wake();
    }
    const fresh = !active && card.open.v < 0.05;
    active = c;
    accent = getComputedStyle(root).getPropertyValue("--accent");
    c.bar.label.classList.add("on");
    const { entry } = c;
    [entry.name, entry.kind, [entry.photo.place, showDate(entry.photo.date)].filter(Boolean).join(" · ")]
      .forEach((t, i) => { [name, kind, where][i].textContent = t; });

    // The icon stands in, blurred, until the photo arrives; then they cross-fade.
    const layer = make("div", "peek-layer");
    const under = make("img", "peek-icon"), img = make("img");
    under.src = c.img.src;
    img.onload = () => img.classList.add("ready");
    img.src = photoUrl(entry.photo.id);
    img.style.objectPosition = entry.photo.focus;
    under.alt = img.alt = "";
    layer.append(under, img);
    if (fresh) frame.replaceChildren();
    frame.append(layer);
    requestAnimationFrame(() => layer.classList.add("ready"));
    while (frame.children.length > 3) frame.firstChild.remove();
    setTimeout(() => { while (layer.previousSibling) layer.previousSibling.remove(); }, 260);

    const i = bars.indexOf(c.bar);
    bars.slice(Math.max(0, i - 1), i + 2).forEach((b) => b.up.forEach((x) => fetchPhoto(x.entry.photo.id)));
    place();
    if (fresh) for (const k of ["x", "y", "w", "h"]) { card[k].v = card[k].to; card[k].speed = 0; }
    card.open.to = 1;
    wake();
  }

  // ---------- Pointer and keys ----------
  function cellAt(x, y) {
    const bar = bars[clamp(Math.floor(x / box.slot), 0, bars.length - 1)];
    let best = null, near = Infinity;
    for (const c of bar.up) {
      const d = Math.hypot((c.x.to - x) / 1.5, c.y.to - y);
      if (d < near) { near = d; best = c; }
    }
    // A little slack above each stack, so sweeping over the tops doesn't flicker.
    return best && y > box.h - bar.height - box.iconH * 1.2 ? best : null;
  }

  function aim(e) {
    if (!box) return;
    const r = plot.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const c = cellAt(x, y);
    pointer.tx = x;
    pointer.ty = c ? clamp(y, box.h - c.bar.height, box.h) : y;
    if (!pointer.on && pointer.power < 0.05) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
    pointer.on = !!c;
    open(c);
    wake();
  }
  function leave() {
    pointer.on = false;
    open(null);
  }
  plot.addEventListener("pointermove", aim);
  plot.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") aim(e);
  });
  // A finger lifting leaves the photo up to look at; touching anywhere else closes it.
  plot.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") leave(); });
  document.addEventListener("pointerdown", (e) => { if (!plot.contains(e.target)) leave(); });
  plot.addEventListener("click", (e) => {
    if (!active || (e.pointerType && e.pointerType !== "mouse")) return;
    const { id, full } = active.entry.photo;
    zoom(photoUrl(id, "large"), 1000 * full, 1000);
  });

  const go = (c) => {
    if (!c) return;
    cells.forEach((x) => { x.el.tabIndex = x === c ? 0 : -1; });
    c.el.focus({ preventScroll: true });
  };
  plot.addEventListener("focusin", (e) => {
    const c = cells.find((x) => x.el === e.target);
    if (!c || !box || !c.el.matches(":focus-visible")) return;
    Object.assign(pointer, { tx: c.x.to, ty: c.y.to, on: true });
    open(c);
  });
  plot.addEventListener("focusout", (e) => { if (!plot.contains(e.relatedTarget) && !plot.matches(":hover")) leave(); });
  plot.addEventListener("keydown", (e) => {
    const c = cells.find((x) => x.el === document.activeElement);
    if (e.key === "Escape") return leave();
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (!c || !move) return;
    e.preventDefault();
    const n = c.bar.up.indexOf(c);
    if (move[1]) return go(c.bar.up[n + move[1]]);
    let i = bars.indexOf(c.bar) + move[0];
    while (bars[i] && !bars[i].up.length) i += move[0];
    if (bars[i]) go(bars[i].up[Math.min(n, bars[i].up.length - 1)]);
  });

  // ---------- Building ----------
  function load(entries) {
    const byMonth = new Map();
    for (const e of [...entries].sort((a, b) => a.photo.date.localeCompare(b.photo.date))) {
      const m = e.photo.date.slice(0, 7);
      byMonth.set(m, [...(byMonth.get(m) || []), e]);
    }
    const keys = [...byMonth.keys()];
    plot.replaceChildren(canvas);
    box = null;
    cells = [];
    bars = [];
    active = null;
    for (let d = new Date(`${keys[0]}-01T12:00:00Z`); keys.length && d.toISOString().slice(0, 7) <= keys.at(-1); d.setUTCMonth(d.getUTCMonth() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      const label = make("div", "bar-month"), count = make("div", "bar-count");
      const month = showDate(iso, { month: "short" });
      const long = make("span", "long"), short = make("span", "short");
      long.textContent = month;
      short.textContent = month[0];
      label.append(long, short);
      if (!bars.length || iso.slice(5, 7) === "01") label.append(Object.assign(make("b"), { textContent: iso.slice(0, 4) }));
      const bar = { label, count, cells: [], up: [], height: 0 };
      bar.cells = (byMonth.get(iso.slice(0, 7)) || []).map((entry, n) => {
        const el = make("button", "flag-cell"), img = make("img");
        el.type = "button";
        el.tabIndex = -1;
        el.setAttribute("aria-label", [entry.name, entry.kind, entry.photo.place, showDate(entry.photo.date)].filter(Boolean).join(", "));
        img.alt = "";
        img.src = entry.official || photoUrl(entry.photo.id, `icon${entry.icon}`);
        const at = () => ({ v: 0, speed: 0, to: 0 });
        const cell = { entry, bar, el, img, art: null, x: at(), y: at(), size: at(), at: { x: 0, y: 0, scale: 0 }, wait: 0, order: n };
        img.onload = () => { paint(cell); wake(); };
        return cell;
      });
      cells.push(...bar.cells);
      bars.push(bar);
      plot.append(count, label, ...bar.cells.map((c) => c.el));
    }
    if (cells[0]) cells[0].el.tabIndex = 0;
    shown = new Set(entries.map((e) => e.key));
    layout();
    // The stacks drop in, month by month.
    const now = performance.now();
    cells.forEach((c) => {
      c.x.v = c.x.to;
      c.y.v = -40;
      c.size.v = 1;
      c.wait = now + bars.indexOf(c.bar) * 38 + c.order * 22;
    });
    wake();
  }

  function show(entries) {
    shown = new Set(entries.map((e) => e.key));
    if (active && !shown.has(active.entry.key)) leave();
    layout();
    if (!cells.some((c) => c.el.tabIndex === 0 && shown.has(c.entry.key))) {
      const first = cells.find((c) => shown.has(c.entry.key));
      cells.forEach((c) => { c.el.tabIndex = c === first ? 0 : -1; });
    }
    wake();
  }

  function resize() {
    if (!cells.length) return;
    layout();
    if (active && box) place();
    wake();
  }
  addEventListener("resize", resize);
  // The controls above can wrap onto another line once their font arrives, which moves the chart.
  document.fonts?.ready.then(resize);

  return { load, show, resize };
}
