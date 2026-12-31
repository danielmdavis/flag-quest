// VEXIL's style menu, sharing the same saved choice.
(function () {
  const NAMES = { "": "Default", acid: "Acid", dream: "Dream", bolshevik: "Bolshevik", midnight: "Midnight" };
  const root = document.documentElement;
  try {
    const saved = sessionStorage.getItem("vexil-theme");
    if (saved && NAMES[saved]) root.dataset.theme = saved;
  } catch {}

  document.addEventListener("DOMContentLoaded", () => {
    const brand = document.querySelector(".brand");
    const btn = document.getElementById("logo-btn");
    const menu = document.getElementById("theme-menu");
    const label = document.getElementById("theme-label");
    for (const [id, name] of Object.entries(NAMES)) {
      const o = document.createElement("button");
      o.type = "button";
      o.className = "logo-opt";
      o.dataset.themeOption = id;
      o.setAttribute("role", "menuitemradio");
      o.setAttribute("aria-label", `${name} style`);
      o.innerHTML = "<span>Flag Quest</span>";
      o.addEventListener("click", () => pick(id));
      menu.appendChild(o);
    }
    const opts = [...menu.children];
    const isOpen = () => menu.classList.contains("open");

    function mark() {
      const cur = root.dataset.theme || "";
      opts.forEach((o) => o.setAttribute("aria-checked", String(o.dataset.themeOption === cur)));
      label.hidden = !cur;
      label.textContent = cur ? NAMES[cur] : "";
    }
    function toggle(open) {
      menu.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
    }
    function pick(id) {
      if (id) root.dataset.theme = id;
      else delete root.dataset.theme;
      try {
        if (id) sessionStorage.setItem("vexil-theme", id);
        else sessionStorage.removeItem("vexil-theme");
      } catch {}
      mark();
      toggle(false);
      btn.focus();
    }

    btn.addEventListener("click", (e) => {
      toggle(!isOpen());
      if (isOpen() && e.detail === 0) opts.find((o) => o.getAttribute("aria-checked") === "true").focus();
    });
    document.addEventListener("pointerdown", (e) => { if (!brand.contains(e.target)) toggle(false); });
    brand.addEventListener("keydown", (e) => {
      if (!isOpen()) return;
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      const i = opts.indexOf(document.activeElement);
      if (e.key === "Escape") {
        toggle(false);
        btn.focus();
      } else if (step && i >= 0) {
        opts[(i + step + opts.length) % opts.length].focus();
      }
    });
    mark();
  });
})();
