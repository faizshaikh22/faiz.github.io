(() => {
  /* ---------- Step-through figures ---------- */
  function matchesStep(spec, step) {
    if (!spec) return true;
    for (const part of spec.split(/[\s,]+/).filter(Boolean)) {
      if (part.endsWith("+")) {
        if (step >= parseInt(part, 10)) return true;
      } else if (part.includes("-")) {
        const [a, b] = part.split("-").map((x) => parseInt(x, 10));
        if (step >= a && step <= b) return true;
      } else if (step === parseInt(part, 10)) {
        return true;
      }
    }
    return false;
  }

  function initStepfig(fig) {
    const total = parseInt(fig.dataset.steps || "1", 10);
    const prev = fig.querySelector(".stepfig-prev");
    const next = fig.querySelector(".stepfig-next");
    const ticks = Array.from(fig.querySelectorAll(".lf-tick"));
    const layers = Array.from(fig.querySelectorAll("[data-s]"));
    const caps = Array.from(fig.querySelectorAll("[data-cap]"));

    function render(step) {
      const s = Math.max(1, Math.min(total, step));
      fig.dataset.step = String(s);
      if (prev) prev.disabled = s <= 1;
      if (next) next.disabled = s >= total;
      ticks.forEach((t, i) => {
        const on = i + 1 === s;
        t.classList.toggle("is-on", on);
        t.setAttribute("aria-current", on ? "step" : "false");
      });
      for (const el of layers) {
        const on = matchesStep(el.getAttribute("data-s"), s);
        el.classList.toggle("s-on", on);
        el.classList.toggle("s-off", !on);
      }
      for (const cap of caps) {
        const on = matchesStep(cap.getAttribute("data-cap"), s);
        cap.classList.toggle("cap-on", on);
        cap.classList.toggle("cap-off", !on);
      }
    }

    const current = () => parseInt(fig.dataset.step || "1", 10);
    if (prev) prev.addEventListener("click", () => render(current() - 1));
    if (next) next.addEventListener("click", () => render(current() + 1));
    ticks.forEach((t) => t.addEventListener("click", () => render(parseInt(t.dataset.goto, 10))));
    fig.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        render(current() - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        render(current() + 1);
      }
    });
    render(current());
  }

  /* ---------- Hover / tap definitions ---------- */
  function clampTooltip(term) {
    const tip = term.querySelector(".pc-term-tip");
    if (!tip) return;
    tip.style.setProperty("--tip-shift", "0px");
    const rect = tip.getBoundingClientRect();
    if (rect.width === 0) return;
    const pad = 12;
    let shift = 0;
    if (rect.left < pad) shift = pad - rect.left;
    else if (rect.right > window.innerWidth - pad) shift = window.innerWidth - pad - rect.right;
    if (shift !== 0) tip.style.setProperty("--tip-shift", `${Math.round(shift)}px`);
  }

  function initTerms() {
    const terms = Array.from(document.querySelectorAll(".pc-term"));
    const closeAll = (except) => {
      for (const t of terms) {
        if (t !== except) {
          t.classList.remove("is-open");
          t.setAttribute("aria-expanded", "false");
        }
      }
    };
    const toggle = (term) => {
      const open = !term.classList.contains("is-open");
      closeAll(term);
      term.classList.toggle("is-open", open);
      term.setAttribute("aria-expanded", String(open));
      if (open) clampTooltip(term);
    };
    for (const term of terms) {
      term.addEventListener("mouseenter", () => clampTooltip(term));
      term.addEventListener("focus", () => clampTooltip(term));
      term.addEventListener("click", (e) => {
        e.stopPropagation();
        toggle(term);
      });
      term.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          term.classList.remove("is-open");
          term.setAttribute("aria-expanded", "false");
          term.blur();
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle(term);
        }
      });
    }
    document.addEventListener("click", () => closeAll(null));
  }

  /* ---------- Sidebar: highlight the section being read ---------- */
  function initScrollSpy() {
    const links = Array.from(document.querySelectorAll(".lf-sidebar [data-lf-spy]"));
    if (!links.length || !("IntersectionObserver" in window)) return;
    const byId = new Map(links.map((a) => [a.dataset.lfSpy, a]));
    const heads = Array.from(byId.keys())
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    let active = null;
    const setActive = (id) => {
      if (id === active) return;
      active = id;
      links.forEach((a) => a.classList.toggle("is-active", a.dataset.lfSpy === id));
    };
    const visible = new Set();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        // The active section is the last heading above the reading line.
        const line = window.innerHeight * 0.3;
        let current = null;
        for (const h of heads) {
          if (h.getBoundingClientRect().top <= line) current = h.id;
        }
        setActive(current);
      },
      { rootMargin: "0px 0px -60% 0px", threshold: [0, 1] }
    );
    heads.forEach((h) => observer.observe(h));
    window.addEventListener(
      "scroll",
      () => {
        const line = window.innerHeight * 0.3;
        let current = null;
        for (const h of heads) {
          if (h.getBoundingClientRect().top <= line) current = h.id;
        }
        setActive(current);
      },
      { passive: true }
    );
  }

  function boot() {
    document.querySelectorAll(".stepfig").forEach(initStepfig);
    initTerms();
    initScrollSpy();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
