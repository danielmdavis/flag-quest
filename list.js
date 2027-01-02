// The popup that lists flags, each with its picture, beside whatever is pointed at on the map and statistics pages.
function flagListPopup({ photoUrl }) {
  const EDGE = 8;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function make(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text) n.textContent = text;
    return n;
  }

  const tip = make("div", "flag-list");
  tip.id = "flag-list";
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
  document.addEventListener("pointerdown", (e) => from && !from.contains(e.target) && close());
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
  // Tabbing to a tile can scroll the page, and that shouldn't close its list.
  addEventListener("scroll", () => from && (from.matches(":focus-visible") ? from.dispatchEvent(new Event("focus")) : close()), { passive: true });

  return { open, close, get from() { return from; } };
}
